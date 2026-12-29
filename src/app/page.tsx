import { AppDashboard } from "@/components/AppDashboard";
import { DemoLanding } from "@/components/DemoLanding";

export default function Home() {
  const isConfigured =
    Boolean(process.env.NEXT_PUBLIC_CONVEX_URL) &&
    Boolean(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY);

  return isConfigured ? <AppDashboard /> : <DemoLanding />;
}
