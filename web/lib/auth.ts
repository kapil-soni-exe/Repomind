import NextAuth from "next-auth";
import Github from "next-auth/providers/github";
import {prisma} from '@repomind/db'

export const {handlers,auth,signIn,signOut}=NextAuth({
    providers:[
        Github({
            clientId: process.env.GITHUB_CLIENT_ID!,
            clientSecret: process.env.GITHUB_CLIENT_SECRET!,

            authorization:{params:{scope:"read:user user:email"}}

        }),
    ],
    callbacks:{
        async signIn({user,profile}){
            if(!profile?.id) return false
            const githubId = String(profile.id)

            await prisma.user.upsert({
                where:{githubId},
                update:{
                    name:user.name ?? null,
                    email:user.email?? null
                },
                create:{
                    githubId,
                    name:user.name?? null,
                    email:user.email??null
                }
            });

            return true
        },
      
        async jwt({token,profile}){
            if(profile?.id){
                const dbUser= await prisma.user.findUnique({
                    where:{githubId:String(profile.id)},
                    select:{id:true},
                })
                if(dbUser){
                  token.userId=dbUser.id  
                }
            }
            return token
        },

        async session({session,token}){
            if(token.userId && session.user){
                session.user.id=token.userId as string

            }
            return session
        }

    }

})