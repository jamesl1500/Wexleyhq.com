import { Fragment } from "react";
import { parseDescription, type Inline } from "@/lib/jobs/description";

function Text({ parts }: { parts: Inline[] }) {
  return (
    <>
      {parts.map((p, i) =>
        p.bold ? (
          <strong key={i} className="font-semibold text-stone-900">
            {p.text}
          </strong>
        ) : (
          <Fragment key={i}>{p.text}</Fragment>
        ),
      )}
    </>
  );
}

/** A job description rendered from plain text. Never renders HTML from the text. */
export function JobDescription({ text }: { text: string }) {
  const blocks = parseDescription(text);
  return (
    <div className="space-y-5 text-[0.9875rem] leading-7 text-stone-700">
      {blocks.map((b, i) => {
        if (b.type === "heading") {
          return (
            <h2 key={i} className="pt-3 text-lg font-semibold tracking-tight text-stone-950 first:pt-0">
              {b.text}
            </h2>
          );
        }
        if (b.type === "list") {
          const List = b.ordered ? "ol" : "ul";
          return (
            <List
              key={i}
              className={
                b.ordered
                  ? "list-decimal space-y-2 pl-5 marker:text-stone-400"
                  : "space-y-2 pl-5 [&>li]:relative [&>li]:before:absolute [&>li]:before:top-[0.7em] [&>li]:before:-left-4 [&>li]:before:size-1.5 [&>li]:before:rounded-full [&>li]:before:bg-(--accent)"
              }
            >
              {b.items.map((item, j) => (
                <li key={j}>
                  <Text parts={item} />
                </li>
              ))}
            </List>
          );
        }
        return (
          <p key={i}>
            {b.lines.map((line, j) => (
              <Fragment key={j}>
                {j > 0 && <br />}
                <Text parts={line} />
              </Fragment>
            ))}
          </p>
        );
      })}
    </div>
  );
}
