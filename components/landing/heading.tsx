import type { CSSProperties } from "react";

type Props = { text: string; as?: "h1" | "h2"; className?: string };

/**
 * A section heading that "inks in" when it scrolls into view (letters thicken from hairline to bold,
 * left to right), ripples on hover, and lights up behind the text under the pointer.
 * Words never break across lines; screen readers get the plain text.
 */
export function Heading({ text, as: Tag = "h2", className = "" }: Props) {
  let n = 0;
  return (
    <Tag data-reveal aria-label={text} className={`ink glow-hover ${className}`}>
      {text.split(" ").map((word, w) => (
        <span key={w} aria-hidden>
          <span className="inline-block whitespace-nowrap">
            {Array.from(word).map((ch, c) => <span key={c} className="ic" style={{ ["--n" as string]: n++ } as CSSProperties}>{ch}</span>)}
          </span>{" "}
        </span>
      ))}
    </Tag>
  );
}
