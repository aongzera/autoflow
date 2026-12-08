// Create the shop account, or change its password.
// Usage (from server/):  npm run set-password
//
// Changing the password logs out every PC: all of the account's sessions are deleted.
// Passwords are typed at a hidden prompt, never passed as arguments (those end up in shell history).
import { createInterface } from "node:readline/promises"
import { Writable } from "node:stream"
import bcrypt from "bcryptjs"
import { prisma } from "../src/lib/prisma"

const MIN_PASSWORD_LENGTH = 10
const BCRYPT_COST = 12

// readline echoes what you type; route its output through a stream we can mute for passwords.
let muted = false
const output = new Writable({
  write(chunk, encoding, callback) {
    if (!muted) process.stdout.write(chunk, encoding)
    callback()
  },
})
const rl = createInterface({ input: process.stdin, output, terminal: true })

async function askHidden(question: string): Promise<string> {
  process.stdout.write(question)
  muted = true
  const answer = await rl.question("")
  muted = false
  process.stdout.write("\n")
  return answer
}

async function main() {
  const username = (await rl.question("Username: ")).trim()
  if (!username) throw new Error("Username is required")

  const password = await askHidden("New password: ")
  if (password.length < MIN_PASSWORD_LENGTH) {
    throw new Error(`Password must be at least ${MIN_PASSWORD_LENGTH} characters`)
  }
  const confirm = await askHidden("Repeat password: ")
  if (password !== confirm) throw new Error("Passwords do not match")

  const passwordHash = await bcrypt.hash(password, BCRYPT_COST)

  const [account, removed] = await prisma.$transaction(async (tx) => {
    const account = await tx.account.upsert({
      where: { username },
      create: { username, passwordHash },
      update: { passwordHash },
    })
    const removed = await tx.session.deleteMany({ where: { accountId: account.id } })
    return [account, removed] as const
  })

  console.log(`Password set for "${account.username}". Logged out ${removed.count} session(s).`)
}

main()
  .catch((err) => {
    console.error(err instanceof Error ? err.message : err)
    process.exitCode = 1
  })
  .finally(async () => {
    rl.close()
    await prisma.$disconnect()
  })
