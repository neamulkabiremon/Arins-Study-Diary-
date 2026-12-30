export function AnswerReview({
  correct,
  chosen,
  option,
  why,
}: {
  correct: boolean;
  chosen: boolean;
  option: string;
  why?: string;
}) {
  return (
    <div
      className={
        "rounded-2xl border p-4 text-left break-words " +
        (correct
          ? "border-green-300 bg-green-50 text-green-950"
          : "border-red-200 bg-red-50 text-red-950")
      }
    >
      <strong
        className={"text-sm " + (correct ? "text-green-800" : "text-red-800")}
      >
        {correct ? "✓ Correct" : "✕ Incorrect"}
        {chosen ? " · Your choice" : ""}
      </strong>
      <p className="font-semibold mt-1">{option}</p>
      {why && <p className="mt-2 leading-relaxed">{why}</p>}
    </div>
  );
}
