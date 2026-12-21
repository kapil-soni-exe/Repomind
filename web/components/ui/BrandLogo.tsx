import Image from "next/image";

interface BrandLogoProps {
  className?: string;
}

export function BrandLogo({ className = "h-9 w-auto" }: BrandLogoProps) {
  return (
    <>
      <Image
        src="/RepoMind_LIGHT.png"
        alt="RepoMind"
        width={150}
        height={50}
        priority
        className={`brand-logo-light select-none object-contain ${className}`.trim()}
      />
      <Image
        src="/RepoMind_Dark.png"
        alt="RepoMind"
        width={150}
        height={50}
        priority
        className={`brand-logo-dark select-none object-contain ${className}`.trim()}
      />
    </>
  );
}
