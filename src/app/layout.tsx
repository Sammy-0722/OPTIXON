import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import CornerLogo from "@/components/CornerLogo";

import "./globals.css";

import Sidebar from "@/components/layout/sidebar";
import Topbar from "@/components/layout/topbar";
import { Plus_Jakarta_Sans } from "next/font/google";

const jakarta = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
  subsets: ["latin"],
});


export const metadata: Metadata = {
  title: "OPTIXON -AI Video Analytics",
  description: "AI Video Analytics and Face Recongition Paltform",
};

export default function RootLayout({
  children,
}:{
  children:React.ReactNode;
}){
  return(
   <html lang="en" className={`${jakarta.variable} h-full antialiased`}>
     <body className="min-h-screen bg-[#0b1425]">
  <div className="flex min-h-screen">
    <Sidebar />
    <div className="flex min-w-0 flex-1 flex-col">
      <Topbar />
      <main className="relative flex-1">
        {children}
        
      </main>
    </div>
  </div>
</body>
    </html>
  );
}
