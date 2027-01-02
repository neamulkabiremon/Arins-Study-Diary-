export type Idea = { title: string; body: string; question: string };
export type Guide = {
  title: string;
  author: string;
  overview: string;
  ideas: Idea[];
  scenario: string;
  caution: string;
  action: string;
};
export type Book = Guide & { id: string; topic: string };
export type Review = { level: number; due: string };
export type Exercise = {
  name: string;
  why: string;
  task: string;
  check: string;
};
export type Reading = {
  extra?: Exercise[];
  journal?: Record<
    string,
    { mastery?: Review & { attempts: number }; response: string; done?: string }
  >;
  view?: "Overview" | "Lessons" | "Recall" | "Apply";
  cursor?: number;
  id: string;
  guide?: Guide;
  note?: string;
  saved?: boolean;
  finished?: boolean;
  reviews?: Review[];
};

const shelves = `atomic|Atomic Habits|James Clear|Habits
A habit gets easier to repeat when your surroundings do some of the work. Clear connects tiny actions to identity. Every repetition gives you evidence about the kind of person you are becoming. The payoff may arrive much later than the effort, so design the first few seconds and the immediate reward carefully.
Start with an identity|A target like finishing ten books tells you where to stop. Thinking of yourself as a reader suggests what to do on a quiet Tuesday. Pick a small action that makes the description believable.|What could you do on a bad day that would still count as being a reader?
Trace the loop|A cue gets attention, a craving makes a change appealing, a response delivers it and a reward teaches the brain whether to repeat it. If boredom leads to scrolling, try changing the response while preserving a short break.|Which part of a scrolling habit could you change without giving up the break?
Change the default|Put the book beside the kettle. Pair the first page with your tea, leave a bookmark in place and mark the session when you finish. Visibility, appeal, ease and immediate satisfaction each remove a different obstacle.|How would you make starting easier before relying on willpower?
Make returning easy|Shrink the opening move until starting takes two minutes. After an interruption, return at the next ordinary cue. A giant catch-up session can make the next attempt feel expensive.|What is your smallest useful restart after missing a day?
You intend to study French for an hour but reach for your phone after dinner. Put the phone on charge across the room and leave one French dialogue open on the desk. Read a single exchange aloud before deciding how long to continue.
A streak measures repetition. Test the result separately by trying an unfamiliar conversation or recalling an idea without notes.
After breakfast, read one page before opening social media. Write one sentence from memory.

think|Think and Grow Rich|Napoleon Hill|Goals
Hill argues that a precise ambition can organise attention, learning and cooperation over a long period. The useful question is how a wish becomes a sequence of decisions. His claims about the power of belief go much further than the practical advice warrants.
Define the exchange|Write down what you want, when you want it and what value you can offer in return. The last part forces a goal to survive contact with another person’s needs.|Who benefits if your goal succeeds, and how?
Rehearse the next decision|Hill uses repetition and mental rehearsal to keep a goal in mind. Tie the reminder to a decision you can actually make today, such as protecting a study block.|Which action should follow your daily reminder?
Borrow missing expertise|Specialised knowledge becomes useful when organised around a problem. Build a small circle of people who can challenge different parts of your plan and tell them exactly what feedback you need.|What would you ask a peer who knows something you do not?
Separate persistence from stubbornness|Keep a reason for continuing and a date to examine results. When evidence changes, revise the route instead of simply increasing effort.|What result would make you change the plan?
You want admission to a research programme. Write a focused project proposal, arrange two independent critiques and revise the weakest claim. Count resolved objections rather than hours spent imagining acceptance.
The book draws heavily on success stories. Belief cannot guarantee wealth, and individual stories can hide luck, opportunity and people who tried the same strategy without success.
Write one measurable goal, one contribution you can make and one assumption to test this week.

frog|Eat That Frog!|Brian Tracy|Focus
Starting small easy tasks can feel productive while the decision that matters keeps getting harder. Tracy recommends choosing work by its consequences, preparing it in advance and giving the most important difficult task a protected first turn.
Rank by consequence|Ask what changes if a task slips by a week. A short application email with a deadline may deserve more attention than a long low-impact report.|Which task would create the largest problem if postponed?
Prepare the starting line|Choose tomorrow’s priority before stopping today. Open the relevant file, collect inputs and define what finished looks like so the first minutes do not become another planning session.|What could you put in place tonight?
Slice the difficult part|For an intimidating project, isolate a small piece that produces visible progress. Draft one argument or solve one representative problem rather than making a longer to-do list.|What concrete output could exist after fifteen minutes?
Stay until a clear boundary|Keep one meaningful task active until a defined stopping point. Park unrelated requests on a list and decide in advance which genuinely urgent events can interrupt you.|What counts as a good reason to switch tasks?
Your application essay is due Friday. Instead of sorting every file, spend the first 25 minutes drafting the paragraph that explains why this programme fits your work. Afterwards, ask a friend which claim still sounds vague.
The most unpleasant task is not always the most valuable. Consider dependencies, energy and urgent responsibilities when choosing the first block.
Pick tomorrow’s highest-consequence task and finish its first concrete piece before checking routine messages.

deep|Deep Work|Cal Newport|Focus
Demanding work depends on staying with a difficult question long enough to build a useful mental picture. Newport argues that this capacity improves with training. Scheduling, communication habits and real recovery determine how often you can use it.
Choose a repeatable rhythm|Some people can reserve entire days. Others need one consistent hour before meetings. Choose a block you can repeat and give it a location, start signal and measurable outcome.|Which rhythm would survive a busy week?
Protect the transition|A quick switch can leave part of your attention on an unfinished conversation. Close loose ends or write a restart note before entering the next demanding task.|Why can a two-minute interruption cost more than two minutes?
Practise tolerating boredom|If every pause becomes a feed check, waiting starts to feel intolerable. Schedule when to check messages and let a few ordinary pauses remain empty.|Which everyday pause could become attention practice?
Close the day deliberately|Review unfinished work, assign it a next step and schedule a time to return. This makes it easier to put the problem down and recover.|What information lets you stop without mentally rehearsing tomorrow?
A cloud engineer has 45 minutes to investigate a latency spike. Set one question, close chat, keep the incident channel available and write a short explanation of the strongest evidence before returning to messages.
Collaboration and responsiveness can be part of excellent work. Agree on urgent channels with your team before going offline.
Protect 40 minutes for one difficult question. End with a written result and a restart note.

friends|How to Win Friends and Influence People|Dale Carnegie|Relationships
Carnegie treats attention, appreciation and dignity as practical foundations for cooperation. A conversation changes when the other person feels accurately understood and has a genuine part in deciding what happens next.
Replace judgment with curiosity|Criticism often starts a defence of character. Describe what happened and invite the other person to explain the constraint you may have missed.|What question could replace a complaint about someone being late?
Make appreciation specific|Point to a real action and its effect. Telling a teammate that their clear handover prevented duplicate work is more credible than a flattering label.|What did someone do recently that made your day easier?
Listen for interests|People care about how a proposal affects their own responsibilities. Summarise their concern in words they recognise and check that you got it right before proposing a solution.|How would you verify that you understood a concern?
Leave room for dignity|Admit your own contribution to a problem early. Invite suggestions and let people change course without a public contest over who was right.|How could someone reconsider a decision without embarrassment?
A colleague resists a deployment change. Ask what went wrong during the last release, repeat their concern and propose a small reversible trial. Agree together on what would count as a reason to stop.
Tact should never silence necessary criticism or hide misconduct. Respect includes being able to disagree and hearing a genuine refusal.
Ask one open question in a difficult conversation and summarise the answer before offering your view.

power|The 48 Laws of Power|Robert Greene|Influence
Greene reads history through a lens of reputation, dependence and competing interests. His stories make it easier to spot the gap between formal authority and actual influence. Read them critically as a collection of competing hypotheses about power.
Map informal influence|The person who approves a project may depend on another person for information. Trace who frames the options, supplies evidence and carries the consequences.|Who shapes a decision before the formal vote?
Notice reputation effects|People interpret an ambiguous act through their existing picture of its author. Consistent delivery, visible evidence and fair credit can protect a team from misleading narratives.|What evidence would correct an unfair impression?
Recognise dependence|A person who controls access to a crucial resource may gain bargaining power. Shared documentation and multiple trusted contacts reduce the risk of one gatekeeper becoming indispensable.|Where could a missing backup turn into a power imbalance?
Compare contradictory advice|Visibility can attract support or invite opposition. Restraint can preserve options or be mistaken for indifference. Decide which conditions matter before accepting a memorable rule.|When might drawing attention make an outcome worse?
Your team’s project stalls despite formal approval. Learn who must maintain it, ask what risks they see and share the decision record. The missing influence may belong to the person responsible for failures.
Historical anecdotes are selective. Deception, humiliation and manufactured dependency can damage trust and harm people. Use this lens to recognise pressure and establish boundaries.
Map one decision, identify an overlooked stakeholder and ask for their concerns before proposing a change.

seduction|The Art of Seduction|Robert Greene|Influence
Greene uses historical portraits to explore attraction, presentation, imagination and emotional influence. A useful critical reading separates the appeal of being seen and understood from the ways those feelings can be exploited.
Notice the role of projection|People sometimes fill gaps in what they know with qualities they hope to find. Ask which impressions come from repeated behaviour and which come from imagination.|What have you observed directly, and what have you inferred?
Understand attention|A thoughtful conversation can make someone feel recognised. Its value comes from genuine interest and space for the other person to choose how much to share.|How does genuine curiosity differ from collecting information to gain leverage?
Look beyond a persona|A striking first impression can conceal a mismatch between words and actions. Watch how someone responds to a small disagreement, a change of plan or a boundary.|Which ordinary behaviour reveals more than a polished introduction?
Recognise manufactured urgency|Sudden pressure or unpredictable attention can feel emotionally powerful. Slow down, consult someone you trust and check whether you feel free to decline.|What would help you distinguish excitement from pressure?
Someone makes a grand promise but repeatedly ignores a simple request for space. Compare the promise with the pattern. State the boundary clearly and take distance if it is ignored.
The book contains manipulative examples. Attraction never implies consent. Mutual interest, honesty and freedom to stop are essential.
Reflect on one interaction. Separate what was said, what happened and what you assumed.

make|Make It Stick|Peter C. Brown, Henry L. Roediger III & Mark A. McDaniel|Learning
Reading something twice can make it feel familiar without making it available when needed. The authors describe how retrieval, spacing and varied practice help learners recognise when and how to use knowledge.
Retrieve first|Close the source and write what you can remember. A failed attempt identifies what to correct, and feedback prevents an error from turning into a habit.|What can a blank page reveal that highlighting cannot?
Space the attempts|Wait long enough that remembering takes some effort. Revisit a difficult idea sooner and gradually widen the gap after successful attempts.|Why might three shorter sessions on different days help?
Mix similar problems|Working through one type repeatedly lets the heading tell you which method to use. Mixing problem types makes you choose the method yourself.|Which two problem types do you often confuse?
Explain and calibrate|Connect an idea to something you already know, predict your performance and check it against delayed results. Confidence becomes more useful when it has evidence.|How would you test whether you can transfer an idea?
Before an AWS practice set, draw a retrieval pipeline from memory. Then compare two scenarios, one about stale documents and another about poor search results. Explain why they call for different fixes.
Difficulty helps only when it supports the skill you want. A confusing instruction or missing prerequisite can make practice harder without making it better.
Close your notes, explain three ideas aloud and check the weakest one against the source.

essential|Essentialism|Greg McKeown|Focus
Every commitment spends time that could have gone elsewhere. McKeown’s approach is to explore options deliberately, decide what deserves attention and remove friction around the few commitments that survive.
Name the trade-off|When a new project sounds worthwhile, ask which existing promise will receive less attention. Put both options on the same calendar.|What would you stop doing to accept a new request?
Set selection criteria|Decide what an opportunity must contribute before evaluating an attractive offer. A clear purpose helps separate a good idea from a good idea for you right now.|What must an opportunity contribute this month?
Recover sunk time|Past investment can keep an unnecessary commitment alive. Ask whether you would join it today at its current cost.|Would you accept this recurring meeting if invited today?
Leave a buffer|A plan that works only under perfect conditions is fragile. Reserve capacity for delays and remove the bottleneck that makes the important task harder.|Where does a small delay disrupt your whole week?
Two new courses compete with French practice and an application deadline. Choose the course that fills a documented prerequisite and put the other on a dated list for reconsideration.
Some obligations cannot be declined freely. Discuss trade-offs and redistribute work fairly instead of pushing the cost onto someone else.
Review one recurring commitment and suggest a shorter or less frequent alternative.

money|The Psychology of Money|Morgan Housel|Decisions
Housel explores why people with similar information make different choices about money. Experience, expectations, uncertainty and time shape decisions that look irrational from the outside.
Look for personal history|Someone who experienced sudden income loss may value security more than someone with a stable history. Understand the experience behind a choice before judging it.|How has a past experience changed your view of uncertainty?
Define enough|Comparison can move the finish line every time circumstances improve. Write down what a satisfying outcome would allow you to do.|What would count as enough if nobody else could see it?
Protect time|Compounding depends on being able to continue through difficult periods. A fragile plan can end early even when its long-run assumptions sound attractive.|What could force a long-term plan to stop early?
Separate luck from skill|A single outcome contains both decisions and events outside anyone’s control. Evaluate the process using what was knowable when the choice was made.|How could a sound decision still produce a poor result?
A friend celebrates a sudden windfall. Before copying the decision, list the other outcomes that were possible and consider what you would have done if the result had gone the other way.
These are reflections on behaviour. Personal financial decisions need current information and a clear understanding of your circumstances.
Write down one decision you made under uncertainty and separate your reasoning from the eventual outcome.`;

export const books: Book[] = shelves.split("\n\n").map((block) => {
  const [heading, overview, ...rest] = block.split("\n");
  const [id, title, author, topic] = heading.split("|");
  const ideas = rest.slice(0, 4).map((line) => {
    const [title, body, question] = line.split("|");
    return { title, body, question };
  });
  const [scenario, caution, action] = rest.slice(4);
  return {
    id,
    title,
    author,
    topic,
    overview,
    ideas,
    scenario,
    caution,
    action,
  };
});
