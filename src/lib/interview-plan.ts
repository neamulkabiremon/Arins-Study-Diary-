// Keep the bank IDs stable so previous results remain attached to their questions.
export const essentials = [0, 25, 3, 60, 10, 16, 75, 76, 140, 165];
export function interviewOrder(ids: number[]) {
  const ordered = [...ids];
  essentials.forEach((id, slot) => {
    const at = ordered.indexOf(id);
    if (at >= 0) [ordered[slot], ordered[at]] = [ordered[at], ordered[slot]];
  });
  return ordered;
}
export const coreAnswers: Record<number, [string, string]> = {
  0: [
    "I’m [name]. I studied [subject], and the part I enjoyed most was [specific topic]. Since then, I’ve been working on [project or job]. That experience is what drew me to [programme].",
    "Keep it to about a minute. Link one real experience to the reason you’re applying.",
  ],
  25: [
    "After school I started in [field]. I changed direction when [real turning point]. I went on to complete [degree], where I particularly enjoyed [module]. That’s the subject I want to take further now.",
    "Keep the dates in order. Explain any change of direction honestly in one sentence.",
  ],
  3: [
    "I work on the systems behind an application. My job is to make releases easier to repeat and keep the service running reliably. A typical part of my day is checking what changed when something goes wrong.",
    "Use a recent example you can explain without sharing confidential details.",
  ],
  60: [
    "At work I can usually get a system running. What I’d like to get better at is explaining why one design holds up under pressure and another doesn’t. That’s why I’m looking for a master’s with a strong research component.",
    "Name one skill your current work hasn’t given you enough time to develop.",
  ],
  10: [
    "What drew me to France was [a specific course or research group]. I looked at [a real project] and it connects closely to a problem I’ve worked on. I’d like to study that problem in more depth and learn how the team approaches it.",
    "Give one reason that’s specific to France and your chosen course. Check it on the university website.",
  ],
  16: [
    "I considered studying in Bangladesh too. What stood out in the French programme was the combination of [module] and [research opportunity]. That particular combination fits the work I want to do next.",
    "Only mention options you actually considered. Explain the fit respectfully.",
  ],
  75: [
    "I’m applying for [official programme name] at [university], starting in [intake]. I’m especially interested in the [track name] track because it builds on my experience in [area].",
    "Check the exact degree, institution, entry year and campus against your application.",
  ],
  76: [
    "I keep coming back to [specific module]. In my last project I ran into [problem], and I’d like to understand it better. The chance to explore that through [verified project or thesis] is what makes this course a good fit for me.",
    "Connect one verified course detail to one concrete problem you’ve faced.",
  ],
  140: [
    "My studies will be funded by [documented source]. I’ve budgeted [amount] for tuition and [amount] per month for living costs in [city]. I can show how those costs are covered in my financial documents.",
    "Use verified amounts only. Leave out speculative earnings and private account numbers.",
  ],
  165: [
    "After graduating I’d like to work on distributed systems, especially how services recover when something fails. I’d like to take more responsibility for design decisions and use what I learn in the master’s to test those decisions properly.",
    "State your genuine plan. Give a realistic first step and explain how this degree helps.",
  ],
};

export const rehearsals = [
  { name: "Campus France", ids: [0, 25, 60, 10, 16, 75, 76, 140, 165, 175] },
  { name: "University", ids: [0, 76, 77, 81, 95, 114, 67, 68, 74, 94] },
  { name: "Visa", ids: [75, 60, 140, 142, 146, 147, 155, 156, 159, 173] },
];
export function dailyInterview(
  ids: number[],
  weak: number[],
  due: number[],
  seen: number[],
) {
  const order = interviewOrder(ids);
  const priority = order.filter((i) => weak.includes(i) && due.includes(i));
  const fresh = order.filter((i) => !seen.includes(i));
  return [
    ...new Set([
      ...priority.slice(0, 1),
      ...fresh.slice(0, 2),
      ...due,
      ...weak,
      ...fresh,
      ...order,
    ]),
  ].slice(0, 3);
}
