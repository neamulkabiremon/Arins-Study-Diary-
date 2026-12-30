import remarkGfm from "remark-gfm";
import Markdown from "react-markdown";
export default function CoachText({ children }: { children: string }) {
  return (
    <div className="min-w-0 max-w-full space-y-3 leading-relaxed [overflow-wrap:anywhere] [&_h1]:text-xl [&_h2]:text-lg [&_h3]:text-base [&_h1]:font-bold [&_h2]:font-bold [&_h3]:font-bold [&_h2]:text-lavender-deep [&_h2]:pt-3 [&_ul]:list-disc [&_ol]:list-decimal [&_ul]:pl-5 [&_ol]:pl-5 [&_li]:mb-2 [&_pre]:whitespace-pre-wrap [&_blockquote]:rounded-xl [&_blockquote]:bg-lavender-soft [&_blockquote]:p-4">
      <Markdown
        remarkPlugins={[remarkGfm]}
        disallowedElements={["img", "a"]}
        unwrapDisallowed
        components={{
          table: ({ children }) => (
            <div className="rounded-xl border overflow-auto">
              <table className="table-fixed w-full text-left text-sm [&_th]:bg-lavender-soft [&_th]:p-2 [&_td]:border-t [&_td]:p-2 [&_td]:align-top">
                {children}
              </table>
            </div>
          ),
        }}
      >
        {children}
      </Markdown>
    </div>
  );
}
