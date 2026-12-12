import { prisma } from "@repomind/db";
import { NextResponse } from "next/server";
import { authenticateApiKey } from "./api-key";


export async function requireApiUser(request:Request){
    const userId = await authenticateApiKey(request.headers.get("authorization"))
    if(!userId){
        return {error:NextResponse.json({error:"Unauthorized"},{status:401})}
    }

    return {userId}
}

// Security N5: Ensure repo belongs to this user (supports both repo.id and "owner/repo")
export async function findOwnedRepo(userId: string, repoParam: string) {
  let decoded: string;
  try {
    decoded = decodeURIComponent(repoParam);
  } catch {
    return null;
  }

  return prisma.repository.findFirst({
    where: { userId, OR: [{ id: decoded }, { fullName: decoded }] },
  });
}