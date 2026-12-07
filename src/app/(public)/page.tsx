import Navbar from "@/components/landing/Navbar";
import Hero from "@/components/landing/Hero";
import Features from "@/components/landing/Features";
import HowItWorks from "@/components/landing/HowItWorks";
import Capabilities from "@/components/landing/Capabilities";
import { CtaBanner, Footer } from "@/components/landing/CtaFooter";

export const metadata = {
  title: "OPTIXON Video Analytics",
  description: "Know what your cameras see, without watching them.",
};

export default function Home() {
  return (
    <div className="min-h-screen bg-[#0a1020] text-slate-200 antialiased selection:bg-blue-600/40">
      <Navbar />
      <main>
        <Hero />
        <Features />
        <HowItWorks />
        <Capabilities />
        <CtaBanner />
      </main>
      <Footer />
    </div>
  );
}