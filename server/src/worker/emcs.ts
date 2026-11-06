// Everything that drives the EMCS website. Ported from the working spike (Documents/spikeTest/spike.ts);
// SPIKE-FINDINGS.md next to it explains why each odd-looking step is needed.
// EMCS URLs are encrypted per navigation and sessions die after ~10 min idle, so every job
// starts a fresh browser and walks login -> search -> claim -> gallery. Nothing can be cached.
import "dotenv/config"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import puppeteer, { Browser, ElementHandle, Page } from "puppeteer"
import { EmcsDocType } from "@prisma/client"

const LOGIN_URL = "https://eclaim3.blueventuregroup.co.th/eclaim/first2.aspx"
const SEARCH_PAGE = "frmMainList.aspx"
const DEBUG_DIR = path.join(os.tmpdir(), "emcs-debug")  // holds customer data, so keep it out of the repo
const IMAGE_TAB = 'a[id$="_lkbImage"]'  // id prefix differs per page, the suffix doesn't

// Text of the option in EMCS's photo-type dropdown. Match by text, the values aren't stable.
const DOC_TYPE_LABEL : Record<EmcsDocType, string> = {
    SUPPORTING_DOC: "เอกสารประกอบ(ศูนย์/อู่)",
    CLAIM_FORM: "ใบเคลม/ใบแจ้งอุบัติเหตุ",
    DRIVER_LICENSE: "ใบขับขี่",
    PRE_REPAIR_CONDITION: "รูปก่อนซ่อม",
    PROGRESS: "รูประหว่างซ่อม",
    COMPLETED: "รูปซ่อมเสร็จ",
}

export type EmcsSession = {
    browser : Browser
    page : Page
    nextDialog : (timeoutMs : number) => Promise<string | null>
}

// EMCS sent us back to the login page: idle too long, or the shared account logged in elsewhere.
export class EmcsSessionExpired extends Error {
    constructor() {
        super("EMCS session expired")
    }
}

function sleep(ms : number) {
    return new Promise<void>((resolve) => setTimeout(resolve, ms))
}

// An unhandled dialog freezes the page, so report a stall instead of hanging forever.
function raceStall<T>(op : Promise<T>, label : string, fallback : T) : Promise<T> {
    let settled = false
    const tracked = op.finally(() => { settled = true })
    return Promise.race([
        tracked,
        sleep(15000).then(() => {
            if (!settled) console.log(`[emcs] ${label} unresponsive for 15s, a dialog is probably blocking the page`)
            return fallback
        }),
    ])
}

// EMCS shows the login form at the same URL when logged out, so look for the form, not a redirect.
async function isLoggedOut(page : Page) {
    for (const frame of page.frames()) {
        const form = await raceStall(frame.$("#username, #txtUserName"), "login form check", null).catch(() => null)
        if (form) return true
    }
    return false
}

// Screenshot + HTML of the page and its frames: the only way to see what went wrong on EMCS.
async function saveDebug(page : Page, label : string) {
    try {
        fs.mkdirSync(DEBUG_DIR, { recursive: true })
        const base = path.join(DEBUG_DIR, `${new Date().toISOString().replace(/[:.]/g, "-")}-${label}`)
        await page.screenshot({ path: `${base}.png`, fullPage: true })
        fs.writeFileSync(`${base}.html`, await page.content())
        for (const [i, frame] of page.frames().entries()) {
            if (frame !== page.mainFrame()) fs.writeFileSync(`${base}-frame${i}.html`, await frame.content())
        }
        console.log(`[emcs] debug saved to ${base}.*`)
    } catch (err) {
        console.log(`[emcs] could not save debug: ${(err as Error).message}`)
    }
}

// Wait for a failed page to settle, then capture it. Never let a frozen page hang the worker.
async function captureFailure(page : Page, label : string) {
    await sleep(1500)
    await raceStall(saveDebug(page, label), "debug capture", undefined)
}

// The payment-reminder overlay. Never touches the ชำระ (pay) button.
async function dismissBillingOverlay(page : Page) {
    return page.evaluate(() => {
        const visible = (el : HTMLElement) => el.getClientRects().length > 0

        // Pinned: the widget's X is a div, not a button
        const pinned = Array.from(document.querySelectorAll<HTMLElement>(".modal__btn-close")).find(visible)
        if (pinned) {
            pinned.click()
            return true
        }

        // Fallback: any other overlay titled แจ้งเตือนค่าบริการ with an X-like control
        const hit = Array.from(document.querySelectorAll<HTMLElement>("div, td, span, b"))
            .find((el) => visible(el) && (el.textContent ?? "").includes("แจ้งเตือนค่าบริการ"))
        if (!hit) return false
        let box : HTMLElement | null = hit
        while (box && box !== document.body) {
            const position = getComputedStyle(box).position
            if (position === "fixed" || position === "absolute") break
            box = box.parentElement
        }
        const scope = box && box !== document.body ? box : document.body
        const close = Array.from(scope.querySelectorAll<HTMLElement>('a, button, input[type="button"], img, div[class*="close"], span[class*="close"]')).find((el) => {
            const label = ((el as HTMLInputElement).value || el.textContent || "").trim()
            if (/ชำระ/.test(label)) return false
            if (/^x\b|^X\b|ปิด|close/i.test(label)) return true
            if (/close/i.test(el.className)) return true
            const img = el.tagName === "IMG" ? (el as HTMLImageElement) : el.querySelector("img")
            return !!img && /x1|close|btn_x/i.test(img.src)
        })
        if (!close) return false
        close.click()
        return true
    })
}

// Click the visible control with this label. Several tiles can share one, so prefer e-Claim, then the rightmost.
// EMCS image buttons have the label baked into the PNG, so those need id-based clicks instead.
async function clickByText(page : Page, text : string) {
    return page.evaluate((wanted) => {
        const controls = Array.from(document.querySelectorAll<HTMLElement>('a, button, input[type="submit"], input[type="button"], input[type="image"], [onclick]'))
        let matches = controls.filter((el) => {
            const label = [el instanceof HTMLInputElement ? el.value : "", el.textContent ?? "", el.getAttribute("alt") ?? "", el.getAttribute("title") ?? "", el.getAttribute("text") ?? ""].join(" ")
            return label.includes(wanted) && el.getClientRects().length > 0
        })
        if (matches.length === 0) return false
        const eClaim = matches.filter((el) => /e-?claim/i.test(el.outerHTML))
        if (eClaim.length > 0) matches = eClaim
        matches.sort((a, b) => b.getBoundingClientRect().right - a.getBoundingClientRect().right)
        matches[0].click()
        return true
    }, text)
}

// ad.aspx: #btnEntry, never #ImageButton1 (e-Catalog). If the click did nothing, post the form directly.
async function clickLandingButton(page : Page, button : ElementHandle<Element>, attempt : number) {
    if (attempt < 2) {
        await raceStall(button.click(), "#btnEntry click", undefined)
        return
    }
    await raceStall(page.evaluate(() => {
        const form = document.forms.namedItem("form1")
        if (!form) return
        for (const name of ["btnEntry.x", "btnEntry.y"]) {
            const input = document.createElement("input")
            input.type = "hidden"
            input.name = name
            input.value = "10"
            form.appendChild(input)
        }
        form.submit()
    }), "landing form submit", undefined)
}

// frmBill_News.aspx: the overlay swallows clicks and #Bntgo's onclick returns false, so fire its postback.
// Never #bntEgarage / #bntMservice, those are other apps.
async function passBillNews(page : Page) {
    if (!await raceStall(page.$("#Bntgo"), "#Bntgo lookup", null)) return false
    await raceStall(
        page.evaluate(() => (window as unknown as { __doPostBack(target : string, arg : string) : void }).__doPostBack("Bntgo", "")),
        "Bntgo postback",
        undefined,
    )
    return true
}

// Login leads through rotating ad/billing pages, each "handle if present, skip if absent".
async function walkToSearchPage(page : Page) {
    const deadline = Date.now() + 150000
    let adAttempts = 0
    let billAttempts = 0
    let tileClicks = 0
    while (!page.url().includes(SEARCH_PAGE)) {
        if (Date.now() > deadline) throw new Error(`never reached the search page, stuck on ${page.url().split("?")[0]}`)
        try {
            const url = page.url()
            // On frmBill_News the overlay reopens forever and dismissing it can freeze the page
            if (!url.includes("frmBill_News.aspx")) await raceStall(dismissBillingOverlay(page), "overlay check", false)

            const nav = page.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 20000 }).catch(() => null)
            let acted = false
            if (url.includes("ad.aspx")) {
                const button = await raceStall(page.$("#btnEntry"), "#btnEntry lookup", null)
                if (button) {
                    await clickLandingButton(page, button, ++adAttempts)
                    acted = true
                } else {
                    acted = await raceStall(clickByText(page, "คลิกที่นี่เพื่อทำงานต่อในระบบ"), "landing text click", false)
                }
            } else if (url.includes("frmBill_News.aspx")) {
                acted = await passBillNews(page)
                if (acted) billAttempts++  // only real postbacks count, #Bntgo may not be rendered yet
            } else if (tileClicks < 2) {  // capped so a wrong tile can't send us on a random walk
                acted = await clickByText(page, "เข้าสู่ระบบ")
                if (acted) tileClicks++
            }
            if (acted) await nav
            else await sleep(1500)  // page may still be settling
            if (billAttempts >= 3 && page.url().includes("frmBill_News.aspx")) {
                throw new Error("Bntgo postback fired 3 times without leaving frmBill_News")
            }
        } catch (err) {
            if ((err as Error).message.includes("Bntgo")) throw err
            // evaluate can race a navigation ("detached Frame"), so settle and retry
            await sleep(1500)
        }
    }
}

// Dialogs and popups must be handled from the very start: one unanswered alert freezes every page call.
function watchDialogs(browser : Browser, page : Page) {
    let waiter : ((message : string) => void) | null = null
    page.on("dialog", async (dialog) => {
        console.log(`[emcs] dialog: ${dialog.message()}`)
        await dialog.accept().catch(() => {})
        waiter?.(dialog.message())
        waiter = null
    })

    // Emcs_Popup is a same-origin window, so its alert blocks the main page too
    browser.on("targetcreated", async (target) => {
        try {
            if (target.type() !== "page") return
            const popup = await target.page()
            if (!popup || popup === page) return
            popup.on("dialog", (dialog) => { dialog.accept().catch(() => {}) })
            // The alert may have opened before the listener above was attached
            const cdp = await popup.createCDPSession()
            await cdp.send("Page.enable").catch(() => {})
            await cdp.send("Page.handleJavaScriptDialog", { accept: true }).catch(() => {})
            await cdp.detach().catch(() => {})
            await sleep(1000)  // let it navigate so url() is populated
            if (popup.url().includes("Emcs_Popup")) {
                await popup.close()
                await page.bringToFront()
            }
        } catch {
            // popup may already be gone
        }
    })

    return (timeoutMs : number) => new Promise<string | null>((resolve) => {
        const timer = setTimeout(() => { waiter = null; resolve(null) }, timeoutMs)
        waiter = (message) => { clearTimeout(timer); resolve(message) }
    })
}

// W5: start a browser, log in, and stop on the search page. Always pair with closeEmcs.
export async function openEmcs() : Promise<EmcsSession> {
    const username = process.env.EMCS_USER
    const password = process.env.EMCS_PASS
    if (!username || !password) throw new Error("EMCS_USER / EMCS_PASS missing from .env")

    const browser = await puppeteer.launch({ headless: false, slowMo: 50, defaultViewport: null, args: ["--window-size=1400,1000"] })
    const page = (await browser.pages())[0] ?? await browser.newPage()
    try {
        // tsx wraps functions in __name(), which doesn't exist inside the browser
        const nameShim = "window.__name = window.__name || ((fn) => fn);"
        await page.evaluateOnNewDocument(nameShim)
        await page.evaluate(nameShim).catch(() => {})
        const nextDialog = watchDialogs(browser, page)

        await page.goto(LOGIN_URL, { waitUntil: "domcontentloaded" })
        await page.evaluate(() => {
            const banner = document.getElementById("divPR")  // an image modal can cover the form
            if (banner && banner.style.display !== "none") banner.querySelector<HTMLElement>(".cancel")?.click()
        })
        // Must type, not set the value: a keyup handler copies the password into hidden fields
        await page.type("#username", username)
        await page.type("#password", password)
        const nav = page.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 30000 })
        await page.click("#cmdOk")
        await nav
        if (await page.$("#username")) {
            const reason = await page.$eval("#lblError", (el) => el.textContent?.trim() ?? "").catch(() => "")
            throw new Error(`EMCS login failed: ${reason}`)
        }

        await walkToSearchPage(page)
        return { browser, page, nextDialog }
    } catch (err) {
        await captureFailure(page, "login-failed")
        await browser.close().catch(() => {})
        throw err
    }
}

export async function closeEmcs(session : EmcsSession) {
    await session.browser.close().catch(() => {})
}

// Search by plate, pick the row with our claim number (one plate can have several claims),
// and open the upload panel. Returns the photo type of each image the claim already has.
export async function openClaimGallery({ page } : EmcsSession, licensePlate : string, claimDocNo : string) {
    try {
        return await walkToGallery(page, licensePlate, claimDocNo)
    } catch (err) {
        await captureFailure(page, "open-claim-failed")
        throw err
    }
}

async function walkToGallery(page : Page, licensePlate : string, claimDocNo : string) {
    await page.waitForSelector("#txtSearch_Word", { timeout: 20000 })
    await page.type("#txtSearch_Word", licensePlate.replace(/\s+/g, ""))  // search wants no spaces
    const searchNav = page.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 20000 }).catch(() => null)
    await page.click("#btnSearch")
    await searchNav

    const grid = await page.waitForSelector("#grvBoxDetail", { timeout: 15000 }).catch(() => null)
    if (!grid) throw new Error(`EMCS has no claims for plate ${licensePlate}`)
    const linkId = await page.evaluate((claimNo) => {
        const row = Array.from(document.querySelectorAll("#grvBoxDetail tr"))
            .find((tr) => (tr.textContent ?? "").includes(claimNo) && tr.querySelector('a[id$="lkbClaimID"]'))
        return row?.querySelector('a[id$="lkbClaimID"]')?.id ?? null
    }, claimDocNo)
    if (!linkId) throw new Error(`claim ${claimDocNo} not found under plate ${licensePlate}`)

    const claimNav = page.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 30000 })
    await page.click(`#${linkId}`)
    await claimNav

    await page.waitForSelector(IMAGE_TAB, { timeout: 20000 })
    if (!await page.$eval(IMAGE_TAB, (el) => el.hasAttribute("disabled"))) {
        const galleryNav = page.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 30000 })
        await page.click(IMAGE_TAB)
        await galleryNav
    }

    // The page lists every image twice, so go by distinct row numbers, not elements
    const existingImages = await page.$$eval('[id$="_lbl_ROW_NUM"]', (els) => {
        const typeByRow = new Map<string, string>()
        for (const el of els) {
            const type = document.getElementById(el.id.replace("_lbl_ROW_NUM", "_lbl_IMAGE_DESC"))?.textContent?.trim()
            typeByRow.set(el.textContent?.trim() ?? "", type || typeByRow.get(el.textContent?.trim() ?? "") || "")
        }
        return Array.from(typeByRow.values())
    })
    await page.waitForSelector("#div_ix5 a", { visible: true, timeout: 20000 })
    await page.click("#div_ix5 a")
    await page.waitForSelector("#ix5", { visible: true, timeout: 10000 })
    return existingImages
}

// Compare the gallery before and after a batch. Returns a message per photo type that came up short.
// Only short counts matter: staff share this account and may add images at the same time.
export function findMissingUploads(before : string[], after : string[], docTypes : EmcsDocType[]) {
    const countOf = (images : string[], label : string) => images.filter((type) => type.includes(label)).length
    const missing : string[] = []
    for (const docType of new Set(docTypes)) {
        const label = DOC_TYPE_LABEL[docType]
        const expected = docTypes.filter((type) => type === docType).length
        const added = countOf(after, label) - countOf(before, label)
        if (added < expected) missing.push(`${label}: expected ${expected} new, found ${added}`)
    }
    return missing
}

// W6: upload one file. Throws unless EMCS confirms with its "Upload Complete!!" alert.
// A "Target closed" / "detached Frame" error here means the tab died: stop the job, don't retry
// on this session, because that file may or may not have landed (SPIKE-FINDINGS.md §4).
// EmcsSessionExpired means the same for the file, but the caller can log in again and find out.
export async function uploadPhoto({ page, nextDialog } : EmcsSession, filePath : string, docType : EmcsDocType) {
    try {
        await uploadThroughFrame(page, nextDialog, filePath, docType)
    } catch (err) {
        await captureFailure(page, "upload-failed")
        if (await isLoggedOut(page)) throw new EmcsSessionExpired()
        throw err
    }
}

async function uploadThroughFrame(page : Page, nextDialog : EmcsSession["nextDialog"], filePath : string, docType : EmcsDocType) {
    // The iframe reloads after every upload, so old handles are dead: look everything up again
    const frameElement = await page.waitForSelector("#frameUpload", { timeout: 10000 })
    const frame = await frameElement?.contentFrame()
    if (!frame) throw new Error("#frameUpload has no content frame")
    const fileInput = await frame.waitForSelector('input[type="file"]', { timeout: 30000 })
    if (!fileInput) throw new Error("file input not found in upload iframe")

    // Type first: EMCS rejects an upload with no type selected
    const typeLabel = DOC_TYPE_LABEL[docType]
    const typeSelected = await frame.evaluate((wanted) => {
        for (const select of Array.from(document.querySelectorAll("select"))) {
            const option = Array.from(select.options).find((o) => (o.textContent ?? "").includes(wanted))
            if (option) {
                select.value = option.value
                select.dispatchEvent(new Event("change", { bubbles: true }))
                return true
            }
        }
        return false
    }, typeLabel)
    if (!typeSelected) throw new Error(`no photo type "${typeLabel}" in the upload dropdown`)

    await (fileInput as ElementHandle<HTMLInputElement>).uploadFile(filePath)

    const button = (await frame.evaluateHandle(() => {
        const controls = Array.from(document.querySelectorAll<HTMLElement>('input[type="submit"], input[type="button"], button, a'))
        return controls.find((el) => /upload|อัพโหลด/i.test(((el as HTMLInputElement).value || el.textContent || "").trim())) ?? null
    })).asElement() as ElementHandle<Element> | null
    if (!button) throw new Error("Upload button not found in upload iframe")

    // Arm both before clicking: the alert can be missed otherwise, and the iframe reloads once it's accepted
    const dialog = nextDialog(20000)
    const reloaded = frame.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 25000 }).catch(() => null)
    await button.click()
    const message = await dialog
    if (!message?.includes("Upload Complete")) {
        throw new Error(message ? `EMCS rejected the upload: ${message}` : "no alert within 20s of clicking Upload")
    }
    await reloaded
    await sleep(1500)  // touching the iframe too early may be what crashed the spike's second upload
}
