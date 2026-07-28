import fs from "fs/promises";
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

async function getFiles(dir) {
    const entries = await fs.readdir(dir, {
        withFileTypes: true,
    });

    let files = [];

    for (const entry of entries) {
        const fullPath = path.join(dir, entry.name);

        if (entry.isDirectory()) {
            files.push(...(await getFiles(fullPath)));
        } else {
            files.push(fullPath);
        }
    }

    return files;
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

    const files = await getFiles(ROOT_DIR);

    console.log(`Found ${files.length} files\n`);

    let success = 0;
    let failed = 0;

    for (let i = 0; i < files.length; i++) {

        const file = files[i];

        const objectKey = path.relative(ROOT_DIR, file);

        console.log(
            `\n[${i + 1}/${files.length}] Processing ${objectKey}`
        );

        try {

            await uploadFile(file, objectKey);

            await sendMessage(objectKey);

            success++;

        } catch (err) {

            failed++;

            console.error(`❌ Failed : ${objectKey}`);

            console.error(err.message);
        }
    }

    console.log("\n==============================");
    console.log("Bulk Migration Completed");
    console.log("==============================");
    console.log(`Successful : ${success}`);
    console.log(`Failed     : ${failed}`);
}

main().catch(console.error);
