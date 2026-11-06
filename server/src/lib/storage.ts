import {
	S3Client,
	ListBucketsCommand,
	ListObjectsV2Command,
	GetObjectCommand,
	PutObjectCommand,
} from "@aws-sdk/client-s3";
import "dotenv/config"
const S3 = new S3Client({
	region: "auto", // Required by SDK but not used by R2
	// Provide your Cloudflare account ID
	endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
	// Retrieve your S3 API credentials for your R2 bucket via API tokens (see: https://developers.cloudflare.com/r2/api/tokens)
	credentials: {
		accessKeyId: process.env.R2_ACCESS_KEY_ID!,
		secretAccessKey: process.env.R2_SECRET_ACCESS_KEY!,
	},
});

// W4: fill in blanks 1–3
export async function downloadImage(key : string) : Promise<Buffer> {
    const response = await S3.send(new GetObjectCommand({
        Bucket: "autoflow",
        Key: key,
    }))
    const bytes = await response.Body!.transformToByteArray()
    return Buffer.from(bytes)
}

export async function uploadImage(key : string, contentType : string,bytes: Buffer){
    const response = await S3.send(new PutObjectCommand({
		Bucket: "autoflow",
		Key: key,
		Body: bytes,
		ContentType: contentType
	}))

}