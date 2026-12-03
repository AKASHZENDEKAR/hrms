import type { Metadata } from "next";
import { HrmsProvider } from "@/context/HrmsContext";
import "./globals.css";

export const metadata: Metadata = {
  title: "PulseHR | HRMS Candidate Assessment Demo",
  description:
    "Interactive HRMS demo environment covering Employees, Attendance, Leave, Payroll, Onboarding, HR Reports, and RBAC.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="antialiased">
        <HrmsProvider>{children}</HrmsProvider>
      </body>
    </html>
  );
}
