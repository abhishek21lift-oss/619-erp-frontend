/**
 * Remote exercise demo media.
 *
 * A raw img tag is deliberate: the library stores an arbitrary https host, so
 * next/image's allowlist cannot apply. One component keeps the raw tag in one
 * place instead of one per screen.
 */
export function ExerciseMedia({ src, alt, className }: {
  src: string | null | undefined;
  alt: string;
  className?: string;
}) {
  if (!src || !/^https?:\/\//i.test(src)) return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- remote demo, not a Next asset
    <img src={src} alt={alt} loading="lazy" decoding="async" className={className} />
  );
}
