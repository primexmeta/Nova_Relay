// npm run reset-2fa: turns two-step sign-in off for the owner. For an owner locked out with no phone and no
// recovery code. It needs shell access to the server (the same as the database), so it proves who you are.
// The app can keep running: it reads the change at the next sign-in.

import dotenv from "dotenv"

dotenv.config({ path: ".env.local", quiet: true })
dotenv.config({ path: ".env", quiet: true })

const main = async () => {
    const { resetTwoFactorForAll } = await import("../lib/auth/two-factor")
    const n = await resetTwoFactorForAll()
    console.log(n ? "Two-step sign-in is off. Sign in with your email and password, then turn it on again in Profile." : "Two-step sign-in was already off.")
    process.exit(0)
}

main().catch((e) => {
    console.error(`Could not reset two-step sign-in: ${e instanceof Error ? e.message : String(e)}`)
    process.exit(1)
})
