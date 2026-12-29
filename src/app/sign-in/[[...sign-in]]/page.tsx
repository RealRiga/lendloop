import { Suspense } from "react";
import { SignIn } from "@clerk/nextjs";
import Link from "next/link";
import { Box, Container, Typography } from "@mui/material";

export default function SignInPage() {
  if (
    !process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY ||
    !process.env.NEXT_PUBLIC_CONVEX_URL
  ) {
    return (
      <Container maxWidth="sm" sx={{ py: 12 }}>
        <Typography variant="h4" gutterBottom>Sign-in is not configured</Typography>
        <Typography color="text.secondary">
          Add the Clerk and Convex environment variables from `.env.example` to enable borrowing.
        </Typography>
      </Container>
    );
  }
  return (
    <Box className="auth-page">
      <Link className="brand" href="/"><span className="brand__mark">LL</span><span>LendLoop</span></Link>
      <Suspense fallback={<Typography>Loading sign-in…</Typography>}>
        <SignIn />
      </Suspense>
    </Box>
  );
}
