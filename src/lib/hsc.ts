export type Paper = {
  id: string;
  subject: string;
  part: number;
  chapters: string[];
  url: string;
};
function paper(
  id: string,
  subject: string,
  part: number,
  items: string,
  url?: string,
): Paper {
  return {
    id,
    subject,
    part,
    chapters: items.split("|"),
    url: url ?? "https://shohopath.com/paper/" + id + "/JB/2025",
  };
}
// Starter topic map. Keys survive edits to display titles and hidden chapters.
export const papers = [
  paper(
    "physics1",
    "Physics",
    1,
    "ভৌত জগৎ ও পরিমাপ|ভেক্টর|গতিবিদ্যা|নিউটনিয়ান বলবিদ্যা|কাজ, শক্তি ও ক্ষমতা|মহাকর্ষ ও অভিকর্ষ|পদার্থের গাঠনিক ধর্ম|পর্যাবৃত্ত গতি|তরঙ্গ|আদর্শ গ্যাস ও গ্যাসের গতিতত্ত্ব",
  ),
  paper(
    "physics2",
    "Physics",
    2,
    "তাপগতিবিদ্যা|স্থির তড়িৎ|চল তড়িৎ|তড়িৎ প্রবাহের চৌম্বক ক্রিয়া ও চুম্বকত্ব|তাড়িতচৌম্বক আবেশ ও পরিবর্তী প্রবাহ|জ্যামিতিক আলোকবিজ্ঞান|ভৌত আলোকবিজ্ঞান|আধুনিক পদার্থবিজ্ঞানের সূচনা|পরমাণুর মডেল ও নিউক্লিয়ার পদার্থবিজ্ঞান|সেমিকন্ডাক্টর ও ইলেকট্রনিক্স|জ্যোতির্বিজ্ঞান",
  ),
  paper(
    "biology1",
    "Biology",
    1,
    "কোষ ও এর গঠন|কোষ বিভাজন|কোষ রসায়ন|অণুজীব|শৈবাল ও ছত্রাক|ব্রায়োফাইটা ও টেরিডোফাইটা|নগ্নবীজী ও আবৃতবীজী উদ্ভিদ|টিস্যু ও টিস্যুতন্ত্র|উদ্ভিদ শারীরতত্ত্ব|উদ্ভিদ প্রজনন|জীবপ্রযুক্তি|জীবের পরিবেশ, বিস্তার ও সংরক্ষণ",
  ),
  paper(
    "biology2",
    "Biology",
    2,
    "প্রাণীর বিভিন্নতা ও শ্রেণিবিন্যাস|প্রাণীর পরিচিতি|পরিপাক ও শোষণ|রক্ত ও সঞ্চালন|শ্বসন ও শ্বাসক্রিয়া|বর্জ্য ও নিষ্কাশন|চলন ও অঙ্গচালনা|সমন্বয় ও নিয়ন্ত্রণ|মানব জীবনের ধারাবাহিকতা|মানবদেহের প্রতিরক্ষা|জিনতত্ত্ব ও বিবর্তন|প্রাণীর আচরণ",
  ),
  paper(
    "hmath1",
    "Higher Math",
    1,
    "ম্যাট্রিক্স ও নির্ণায়ক|ভেক্টর|সরলরেখা|বৃত্ত|বিন্যাস ও সমাবেশ|ত্রিকোণমিতিক অনুপাত|সংযুক্ত কোণের ত্রিকোণমিতিক অনুপাত|ফাংশন ও ফাংশনের লেখচিত্র|অন্তরীকরণ|যোগজীকরণ",
    "https://lokkho.org/hsc-jessore-board-higher-math-1st-paper-2025-mcq",
  ),
  paper(
    "hmath2",
    "Higher Math",
    2,
    "বাস্তব সংখ্যা ও অসমতা|যোগাশ্রয়ী প্রোগ্রাম|জটিল সংখ্যা|বহুপদী ও বহুপদী সমীকরণ|দ্বিপদী বিস্তৃতি|কণিক|বিপরীত ত্রিকোণমিতিক ফাংশন ও ত্রিকোণমিতিক সমীকরণ|স্থিতিবিদ্যা|সমতলে বস্তুকণার গতি|বিস্তার পরিমাপ ও সম্ভাবনা",
    "https://lokkho.org/hsc-jessore-board-higher-math-2nd-paper-2025-mcq",
  ),
  paper(
    "chemistry1",
    "Chemistry",
    1,
    "ল্যাবরেটরির নিরাপদ ব্যবহার|গুণগত রসায়ন|মৌলের পর্যায়বৃত্ত ধর্ম ও রাসায়নিক বন্ধন|রাসায়নিক পরিবর্তন|কর্মমুখী রসায়ন",
  ),
  paper(
    "chemistry2",
    "Chemistry",
    2,
    "পরিবেশ রসায়ন|জৈব রসায়ন|পরিমাণগত রসায়ন|তড়িৎ রসায়ন|অর্থনৈতিক রসায়ন",
  ),
  paper(
    "ict",
    "ICT",
    0,
    "বিশ্ব ও বাংলাদেশ প্রেক্ষিত|কমিউনিকেশন সিস্টেমস ও নেটওয়ার্কিং|সংখ্যা পদ্ধতি ও ডিজিটাল ডিভাইস|ওয়েব ডিজাইন পরিচিতি ও HTML|প্রোগ্রামিং ভাষা|ডেটাবেজ ম্যানেজমেন্ট সিস্টেম",
    "https://somadhan.app/board-questions/hsc/jashore/2025/ict",
  ),
  paper(
    "bn1",
    "Bangla",
    1,
    "বাঙ্গালার নব্য লেখকদিগের প্রতি নিবেদন|অপরিচিতা|সাহিত্যে খেলা|বিলাসী|অর্ধাঙ্গী|যৌবনের গান|জীবন ও বৃক্ষ|গন্তব্য কাবুল|মাসি-পিসি|কপিলদাস মুর্মুর শেষ কাজ|নেকলেস|রেইনকোট|ঋতু বর্ণন|বিভীষণের প্রতি মেঘনাদ|সোনার তরী|বিদ্রোহী|সুচেতনা|প্রতিদান|তাহারেই পড়ে মনে|পদ্মা|আঠারো বছর বয়স|ফেব্রুয়ারি ১৯৬৯|আমি কিংবদন্তির কথা বলছি|প্রত্যাবর্তনের লজ্জা|লালসালু|সিরাজউদ্দৌলা",
    "https://proyash.study/past-questions/hsc/jessore-board/2025/bangla-1st",
  ),
  paper(
    "bn2",
    "Bangla",
    2,
    "উচ্চারণ|বানান|ব্যাকরণিক শব্দশ্রেণি|শব্দগঠন ও সমাস|বাক্যতত্ত্ব|প্রয়োগ ও অপপ্রয়োগ|পরিভাষা ও অনুবাদ|দিনলিপি ও প্রতিবেদন|পত্র ও আবেদন|সারাংশ ও সারমর্ম|ভাবসম্প্রসারণ|সংলাপ ও খুদে গল্প|প্রবন্ধ রচনা",
    "https://onlinereadingroombd.com/articles/show/882",
  ),
  paper(
    "en1",
    "English",
    1,
    "Education and Life|Art and Craft|Myths and Literature|History|Human Rights|Dreams|Youthful Achievers|Relationships|Adolescence|Lifestyle|Peace and Conflict|Environment and Nature|Reading comprehension & vocabulary|Summary & theme|Graphs and charts|Story completion|Informal letters",
    "https://www.babarenglish.com/post/hsc-2025-english-1st-paper-jashore-board-questions-with-answer",
  ),
  paper(
    "en2",
    "English",
    2,
    "Prepositions|Special words and phrases|Completing sentences|Right forms of verbs|Narration|Modifiers|Connectors|Synonyms and antonyms|Punctuation|Formal letters and applications|Paragraphs|Comparison and contrast|Cause and effect",
    "https://www.babarenglish.com/post/hsc-2025-english-2nd-paper-jashore-board-questions-with-answers",
  ),
];
export const subjects = [...new Set(papers.map((p) => p.subject))];
export type Attempt = {
  date: string;
  kind: "Paper" | "AI" | "Recall";
  points: number;
  total: number;
  ref: string;
};
export type Entry = {
  done?: string;
  reviews: string[];
  scores: Attempt[];
  name?: string;
  hidden?: boolean;
  priority?: boolean;
};
export type MockPart = {
  name: "MCQ" | "Written" | "Practical";
  earned: number;
  max: number;
};
export type Mock = {
  id: string;
  date: string;
  paper: string;
  parts: MockPart[];
};
export type Tracker = {
  mocks?: Mock[];
  confirmed?: boolean;
  deadline: string;
  estimate: number;
  entries: Record<string, Entry>;
  extra: Record<string, string[]>;
};
export function empty(): Entry {
  return { reviews: [], scores: [] };
}
export function initialTracker(): Tracker {
  return { deadline: "2027-01-04", estimate: 60, entries: {}, extra: {} };
}
export function chapters(data: Tracker, p: Paper) {
  return [...p.chapters, ...(data.extra[p.id] ?? [])].map((title, index) => {
    const key = p.id + "-" + index,
      e = data.entries[key] ?? empty();
    return { key, p, index, e, title: e.name || title };
  });
}
export type Unit = ReturnType<typeof chapters>[number];
export function latest(e: Entry, kind: Attempt["kind"]) {
  return e.scores.filter((x) => x.kind === kind).at(-1);
}
export function stats(list: Unit[]) {
  const rows = list.filter((r) => !r.e.hidden);
  const passes = [0, 1, 2, 3].map(
    (n) => rows.filter((r) => r.e.done && r.e.reviews.length >= n).length,
  );
  const tested = rows
    .map((r) => latest(r.e, "Paper"))
    .filter((x): x is Attempt => !!x);
  const ratio = (n: number, d: number) => (d ? Math.round((100 * n) / d) : 0);
  const total = rows.length;
  return {
    total,
    passes,
    coverage: ratio(passes[0], total),
    remaining: total * 4 - passes.reduce((a, b) => a + b, 0),
    tested: tested.length,
    marks: tested.length
      ? ratio(
          tested.reduce((n, x) => n + x.points, 0),
          tested.reduce((n, x) => n + x.total, 0),
        )
      : null,
  };
}
export function until(date: string, today: string) {
  return Math.max(
    0,
    Math.round((Date.parse(date) - Date.parse(today)) / 86400000),
  );
}
export function queue(rows: Unit[]) {
  function rank(r: Unit) {
    const a = latest(r.e, "Paper");
    return (
      (r.e.priority ? -10 : 0) +
      (!r.e.done
        ? 0
        : a && a.points / a.total < 0.8
          ? 1
          : !a
            ? 2
            : 3 + r.e.reviews.length)
    );
  }
  return rows
    .filter(
      (r) =>
        !r.e.hidden &&
        (!r.e.done ||
          r.e.reviews.length < 3 ||
          !latest(r.e, "Paper") ||
          rank({ ...r, e: { ...r.e, priority: false } }) === 1),
    )
    .sort((a, b) => rank(a) - rank(b));
}

export function dailyChapters(rows: Unit[], deadline: string, today: string) {
  const days = until(deadline, today),
    urgent = deadline >= today && days <= 7;
  return rows
    .filter((u) => !u.e.hidden)
    .map((u) => {
      const e = u.e,
        paper = latest(e, "Paper"),
        last = e.scores.at(-1);
      const ratio = (s?: Attempt) => (s && s.total ? s.points / s.total : 1);
      const weak = ratio(last) < 0.8 || ratio(paper) < 0.8;
      const gap = [1, 3, 7][e.reviews.length] ?? 14;
      const since = e.reviews.at(-1) ?? e.done;
      const elapsed = since ? until(today, since) : 0;
      const due =
        !!since &&
        e.reviews.length < 3 &&
        elapsed >=
          (urgent ? Math.min(gap, Math.max(1, Math.floor(days / 3))) : gap);
      const score =
        (e.priority ? 40 : 0) +
        (weak ? 60 : 0) +
        (due ? 35 : 0) +
        (!e.done ? 18 : !paper ? 15 : 0) +
        (urgent && e.done && !paper ? 10 : 0) -
        (last?.date === today ? 30 : 0) -
        (since === today ? 18 : 0);
      const reason = weak
        ? "Retry missed concepts · " +
          Math.round(100 * Math.min(ratio(last), ratio(paper))) +
          "%"
        : !e.done
          ? "First reading"
          : due
            ? "Revision " + (e.reviews.length + 1) + " due"
            : !paper
              ? "Try a paper"
              : "Recall";
      return { u, score, reason };
    })
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);
}
