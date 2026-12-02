import "dotenv/config"
import {Worker} from "bullmq"


const redisUrl= new URL(process.env.REDIS_URL!)

const worker = new Worker(
    "review-pr",
    async(job)=>{
        console.log("got job:", job.id, job.data)
    },
    {
        connection:{
            host:redisUrl.hostname,
            port:Number(redisUrl.port)||6379,
            password:redisUrl.password||undefined

        }
    }
);
worker.on("completed", (job) => console.log("done:", job.id));
worker.on("failed", (job, err) => console.log("failed:", job?.id, err.message));

console.log("worker started");