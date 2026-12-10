import type { CSSProperties } from "react";

type Props = { text: string; className?: string; onLoad?: boolean };

/**
 * A subtitle whose words come into focus one after another, then underlines draw under its key words.
 * Mark key words with a leading * ("*Sales, *costs"). With onLoad it plays on page load (for the hero);
 * otherwise it plays when it scrolls into view. Key words keep a slow highlight cycling through them.
 */
export function Sub({ text, className = "", onLoad = false }: Props) {
  let k = 0;
  return (
    <p data-reveal={onLoad ? undefined : ""} className={`sub ${onLoad ? "sub-load" : ""} ${className}`}>
      {text.split(" ").map((raw, n) => {
        const key = raw.startsWith("*");
        const word = key ? raw.slice(1) : raw;
        const m = word.match(/^(.*?)([.,;:!?]*)$/)!;
        const style = { ["--n" as string]: n, ["--k" as string]: key ? k++ : 0 } as CSSProperties;
        return (
          <span key={n}>
            <span className="sw" style={style}>{key ? <><span className="key">{m[1]}</span>{m[2]}</> : word}</span>{" "}
          </span>
        );
      })}
    </p>
  );
}
