import { createReadStream } from "fs";
import path from "path";

import { S3Client } from "@aws-sdk/client-s3";
import { Upload } from "@aws-sdk/lib-storage";

import {
    SQSClient,
    SendMessageCommand,
} from "@aws-sdk/client-sqs";

const ROOT_DIR = "/data";

const SOURCE_BUCKET = "tushar-migration-source-bucket";
const DESTINATION_BUCKET = "tushar-migration-destination-bucket";

const QUEUE_URL =
    "https://sqs.eu-north-1.amazonaws.com/551656632415/migration-queue";

const REGION = "eu-north-1";

const s3 = new S3Client({
    region: REGION,
});

const sqs = new SQSClient({
    region: REGION,
});

// File path passed by watcher.sh
const localFile = process.argv[2];

if (!localFile) {
    console.error("❌ No file path received.");
    process.exit(1);
}

async function uploadFile(localFile, objectKey) {

    const stream = createReadStream(localFile);

    const upload = new Upload({
        client: s3,
        params: {
            Bucket: SOURCE_BUCKET,
            Key: objectKey,
            Body: stream,
        },
        queueSize: 4,
        partSize: 10 * 1024 * 1024,
    });

    await upload.done();

    console.log(`✅ Uploaded : ${objectKey}`);
}

async function sendMessage(objectKey) {

    const message = {
        sourceBucket: SOURCE_BUCKET,
        destinationBucket: DESTINATION_BUCKET,
        objectKey,
    };

    await sqs.send(
        new SendMessageCommand({
            QueueUrl: QUEUE_URL,
            MessageBody: JSON.stringify(message),
        })
    );

    console.log(`📨 SQS Sent : ${objectKey}`);
}

async function main() {

    // Ignore directories if somehow passed
    const objectKey = path.relative(ROOT_DIR, localFile);

    console.log(`\nProcessing: ${objectKey}`);

    await uploadFile(localFile, objectKey);

    await sendMessage(objectKey);

    console.log("🎉 Real-time upload completed.");
}

main().catch((err) => {
    console.error("❌ Error:", err);
});
