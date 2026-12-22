import Link from "next/link";
import { RichText } from "@/components/content/rich-text";
import type { ContentBlock, FaqItem } from "@/lib/content/types";

export function ContentBlocks({ blocks }: { blocks: ContentBlock[] }) {
  return (
    <>
      {blocks.map((block, index) => {
        if (block.type === "paragraph") {
          return (
            <p key={index}>
              <RichText text={block.text} />
            </p>
          );
        }
        if (block.type === "subheading") {
          return <h3 key={index}>{block.text}</h3>;
        }
        if (block.type === "list") {
          const Tag = block.ordered ? "ol" : "ul";
          return (
            <Tag key={index}>
              {block.items.map((item, itemIndex) => (
                <li key={itemIndex}>
                  <RichText text={item} />
                </li>
              ))}
            </Tag>
          );
        }
        if (block.type === "callout") {
          return (
            <aside key={index} className="ed-callout">
              {block.title ? (
                <p className="ed-callout-title">{block.title}</p>
              ) : null}
              <p>
                <RichText text={block.text} />
              </p>
            </aside>
          );
        }
        const { table } = block;
        return (
          <div key={index} className="ed-table-wrap">
            <table className="ed-table">
              {table.caption ? <caption>{table.caption}</caption> : null}
              <thead>
                <tr>
                  {table.headers.map((header) => (
                    <th key={header} scope="col">
                      {header}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {table.rows.map((row, rowIndex) => (
                  <tr key={rowIndex}>
                    {row.map((cell, cellIndex) =>
                      cellIndex === 0 ? (
                        <th key={cellIndex} scope="row">
                          <RichText text={cell} />
                        </th>
                      ) : (
                        <td key={cellIndex}>
                          <RichText text={cell} />
                        </td>
                      ),
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      })}
    </>
  );
}

export function FaqList({ faqs }: { faqs: readonly FaqItem[] }) {
  return (
    <div className="ed-faq">
      {faqs.map((faq) => (
        <details key={faq.question}>
          <summary>{faq.question}</summary>
          <div>
            <p>
              <RichText text={faq.answer} />
            </p>
          </div>
        </details>
      ))}
    </div>
  );
}

export function Breadcrumbs({
  items,
}: {
  items: readonly { href?: string; label: string }[];
}) {
  return (
    <nav aria-label="Breadcrumb" className="ed-breadcrumbs">
      {items.map((item, index) => (
        <span key={`${item.label}-${index}`}>
          {index > 0 ? (
            <span aria-hidden="true" className="mr-1.5 text-[var(--lp-subtle)]">
              /
            </span>
          ) : null}
          {item.href ? (
            <Link href={item.href}>{item.label}</Link>
          ) : (
            <span aria-current="page">{item.label}</span>
          )}
        </span>
      ))}
    </nav>
  );
}
