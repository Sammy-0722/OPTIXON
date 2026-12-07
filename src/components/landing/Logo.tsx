import Link from "next/link";

export default function Logo() {
  return (
    <Link href="/" aria-label="OPTIXON home" className="inline-flex flex-col leading-none">
      <span className="text-[18px] font-extrabold tracking-[0.12em] text-white">OPTIXON</span>
      <span className="mt-1 text-[9px] font-medium tracking-[0.3em] text-blue-500">VIDEO ANALYTICS</span>
    </Link>
  );
}