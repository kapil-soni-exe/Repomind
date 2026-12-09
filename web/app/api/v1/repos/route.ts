import { requireApiUser } from "@/lib/v1_auth";
import { prisma } from "@repomind/db";
import { NextResponse } from "next/server";

export async function GET(request:Request) {
    const auth = await requireApiUser(request)
    if("error" in auth){
        return auth.error
    }
    const repos = await prisma.repository.findMany({
        where:{userId:auth.userId,enabled:true},
        select:{id:true,fullName:true,enabled:true},
        orderBy:{fullName:"asc"}
    })

    return NextResponse.json({repositories:repos})
}