"use client";

import { useRoadmap } from "./RoadmapProvider";
import { quizScore } from "@/lib/progress";

/** Text fields are HTML rendered from our own Markdown on the server. */
export type QuizItem = { q: string; kind: string; code?: string; options: { text: string; why: string }[]; answer: number };
const kinds: Record<string, string> = { concept: "Concept", scenario: "Scenario", code: "Read the code", output: "Predict the output" };

export default function Quiz({ slug, items }: { slug: string; items: QuizItem[] }) {
  const { progress, ready, update } = useRoadmap();
  const given = (ready && progress.quiz[slug]) || [];
  const score = quizScore(given, items.map((i) => i.answer));

  // Answering removes the button that had focus, so move focus on. Otherwise keyboard users land at the top of the page.
  const focus = (selector: string) => requestAnimationFrame(() => document.querySelector<HTMLElement>(selector)?.focus({ preventScroll: true }));

  const choose = (qi: number, oi: number) => { focus(`#verdict-${qi + 1}`); update((p) => {
    const answers = items.map((_, i) => p.quiz[slug]?.[i] ?? null);
    if (answers[qi] !== null) return p;
    answers[qi] = oi;
    const finished = answers.every((a) => a !== null);
    return { ...p, quiz: { ...p.quiz, [slug]: answers }, done: finished ? { ...p.done, [`qz:${slug}`]: Date.now() } : p.done };
  }); };
  const reset = () => { focus(".quiz button.opt"); update((p) => {
    const quiz = { ...p.quiz }, done = { ...p.done };
    delete quiz[slug]; delete done[`qz:${slug}`];
    return { ...p, quiz, done };
  }); };

  return (
    <div className="stack">
      <ol className="quiz">
        {items.map((item, qi) => {
          const picked = given[qi] ?? null;
          const answered = picked !== null;
          return (
            <li key={qi}>
              <fieldset className="q">
                <legend><small>{qi + 1} of {items.length} · {kinds[item.kind]}</small><span className="rich" dangerouslySetInnerHTML={{ __html: item.q }} /></legend>
                {item.code && <div dangerouslySetInnerHTML={{ __html: item.code }} />}
                <div className="opts">
                  {item.options.map((o, oi) => {
                    const mark = !answered ? undefined : oi === item.answer ? "right" : oi === picked ? "wrong" : "other";
                    const body = (
                      <>
                        <span className="ltr" aria-hidden="true">{"ABCDE"[oi]}</span>
                        <span className="rich">
                          <span dangerouslySetInnerHTML={{ __html: o.text }} />
                          {answered && <span className="why"><span className="sr-only">{mark === "right" ? "Correct answer. " : mark === "wrong" ? "Your answer, not correct. " : ""}</span><span dangerouslySetInnerHTML={{ __html: o.why }} /></span>}
                        </span>
                      </>
                    );
                    return answered
                      ? <div key={oi} className="opt" data-mark={mark}>{body}</div>
                      : <button key={oi} type="button" className="opt" onClick={() => choose(qi, oi)}>{body}</button>;
                  })}
                </div>
                <p className="verdict" id={`verdict-${qi + 1}`} tabIndex={-1} hidden={!answered}>{answered ? (picked === item.answer ? "Correct." : `Not quite. The answer is ${"ABCDE"[item.answer]}.`) : ""}</p>
              </fieldset>
            </li>
          );
        })}
      </ol>
      {score.answered > 0 && (
        <div className="card pad score">
          <p><b>{score.right}/{score.total}</b> <span className="small">{score.answered < score.total ? `${score.total - score.answered} to go` : score.right / score.total >= 0.8 ? "Good. You can move on." : "Read the explanations, then try the chapter once more."}</span></p>
          <button type="button" className="btn btn-sm" onClick={reset}>Start the quiz again</button>
        </div>
      )}
    </div>
  );
}
