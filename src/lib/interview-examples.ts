// Lines follow the immutable interviewBank IDs. A leading * requires personal evidence.
const rows = `
I’m a computer science graduate interested in how we keep services reliable as they grow. That’s what I want to study in more depth.|Give your name, current work and one academic goal in under a minute.
*I grew up in a smaller town and later moved to a city for my studies.|Name your actual hometown. Your current address may be different.
*Living in a busy city has made me more deliberate about planning my day, especially around travel.|Give one concrete change in your routine.
I work on cloud infrastructure and releases. My job is to make it easier to deploy a change and recover if it goes wrong.|Explain what someone benefits from.
*Finishing my computer science degree means the most to me because it took sustained independent work.|Explain why the achievement was difficult.
I can break down a problem. When a release fails, I compare what changed before trying to fix anything.|Give one real outcome.
I’m improving my spoken French. I’m practising short everyday conversations and recording myself to hear where I hesitate.|Mention a habit and how you check progress.
*I separated deadlines from routine work and protected a regular study block each week.|Describe a specific busy week.
*I liked seeing how a small change in code could solve a repetitive problem. That made me curious about larger systems.|Name your first real project.
I’d like you to remember the connection between my work and my study plan. I want to understand why systems fail and how to design them better.|Close on one theme.
France interests me because I want to study computing in an international setting and learn French alongside it. My main reason for choosing a course is the research I could do there.|Name one verified French research group or course.
Working on infrastructure has given me questions I want to explore with researchers and classmates from different backgrounds.|Explain why this stage of your career makes sense.
I’m looking for a chance to connect distributed systems theory with a supervised project in France.|Confirm the project exists in your preferred course.
*One topic I’ve explored is how replicated services behave when the network fails. I was interested in how the authors measured recovery.|Bring the actual paper title, author and one finding. Admit if you have only read an abstract.
*I’d favour a public university if its research group and course options fit my project best.|Compare two specific course features.
English lets me explain technical ideas clearly from the start. I’m also studying French so I can participate outside class.|Verify the language of each programme.
Bangladesh has good options. What I’m looking for abroad is a particular combination of systems research, supervision and an international classroom.|Compare curricula respectfully.
My deciding factor would be which programme lets me test an infrastructure question in a supervised project. Learning French is an additional attraction.|Compare with one real alternative.
*My connection with France began through work. It made me curious about studying there and learning the language.|Use an experience you actually had.
I’d prioritise the research question, the supervisor’s expertise and access to a suitable experimental environment.|Rank two factors.
*I compared university course pages and checked how first and second year study fit together.|Name a page you consulted and what it clarified.
Reading research papers quickly could be challenging. I’d start by summarising each paper’s question and evidence.|Pair the concern with a routine.
I’d check how classes are assessed, ask for early feedback and join a study group.|Describe how you will get feedback in week one.
I could bring practical examples of deployment and recovery to group projects while learning from classmates with different backgrounds.|Keep employer data private.
I’d still choose the strongest match for my research interests, especially the chance to evaluate real systems problems.|Identify one distinguishing academic feature.
*After secondary school I moved into computer science. My degree built the foundation for my work with cloud systems.|Use the exact sequence and explain gaps or changes.
*I completed higher secondary school before starting university. My certificate gives the completion year.|Replace this rehearsal line with the actual year. Distinguish examination and result dates.
*My bachelor’s in computer science is the main qualification. It gives me a foundation for postgraduate work in computing.|State the exact award and institution.
*My cumulative grade is reported on a four-point scale. I use the original scale shown on my transcript.|Give the exact CGPA and avoid unofficial conversions.
*Operating systems and databases helped me understand resource limits and data consistency.|Use transcript titles and one idea from each.
*I found discrete mathematics challenging because proofs took more practice than programming exercises.|Describe one change in study method.
A dependency graph shows which jobs must run first. A cycle means there’s no valid order for those jobs until a dependency changes.|Draw a three-node example.
*I wrote a small programme to validate records. I tested empty fields and duplicates before using it on a larger file.|Describe your own assignment and tests.
Operating systems taught me why processes compete for memory and CPU time. That helps explain why a busy service slows down.|Connect a concept to a symptom.
*I used transactions to keep related updates together so a failure wouldn’t leave half a change committed.|Choose a database you used.
*One term was weaker than my usual performance. I changed my study schedule and tracked the results in later terms.|Only discuss dips actually on the transcript.
*I need more practice with probability before tackling advanced performance modelling.|Compare against published entry requirements.
*I tested myself without notes and reviewed the questions I couldn’t explain clearly.|Use one assessment as evidence.
*I can explain how I structured a course report, selected sources and distinguished my argument from cited work.|Have a genuine writing sample ready.
*The feedback I remember best concerned how clearly I explained my reasoning in assignments.|Use real feedback instead of imagining a reference.
*I studied online with regular coursework and deadlines. I was responsible for organising my study time.|Describe your actual delivery format.
*I used course discussions to ask questions and followed up on written feedback.|Describe a real exchange.
*I usually started with the readings, completed assignments and left time for review before deadlines.|Give a realistic weekly timetable.
*Supervision varied by assessment. I’d explain the arrangements for the particular exam using the course rules.|Check the actual proctoring method. Avoid generalising.
*I chose that university because the study format suited my circumstances and the degree covered the foundations I wanted.|Include one concrete deciding factor.
I’d use dated records from the institution and accreditor covering my enrolment and graduation.|Verify the dates and exact status before naming an accreditor.
*My evidence would be an official statement of the teaching language from the university.|Say whether you have obtained it.
I can walk through my reasoning, show earlier drafts where available and explain what I changed after feedback.|Choose a sample you can defend.
I’d build my routine around class hours and use office hours for questions I previously handled online.|Show how you will participate.
I’d confirm which assessment the programme accepts, gather the required records and check the deadline with admissions.|Never imply recognition is automatic.
*My earlier studies were in a different field. They helped me identify what I wanted from computer science.|Give the exact subject or correct the premise.
*I realised I enjoyed solving technical problems enough to pursue computing formally.|Name the turning point.
*Changing direction meant giving up time I’d already invested. I weighed that against the work I wanted to do long term.|Explain the trade-off calmly.
*I left after my final enrolled term and then moved into computing.|Give the documented month and year if applicable.
*I listed the dates separately and identified which qualification I actually completed.|Check all application records for consistency.
*I learned to explain a technical idea to someone with a different background.|Give a real example from that field.
*My transcript distinguishes transferred credits from coursework completed at the awarding university.|Answer yes or no first and verify the count.
*I decided to change fields once I was sure computing was the direction I wanted to pursue.|Correct the assumption if you never left a programme.
*I tried small programming tasks and found I enjoyed debugging as much as building the first version.|Name a task you personally tried.
My experience in computing has given me a clear reason to study. I know which problems I want to investigate and how I’ll organise the work.|Support confidence with a completed commitment.
I can operate a service today. I want to understand why one design recovers faster than another and how to test that systematically.|Explain a learning gap that requires advanced study.
I now have enough practical context to ask precise questions. More time in the same role alone wouldn’t give me supervised research experience.|Give a recent example.
*I’d start in M1 to build a common theoretical foundation before specialising further.|Check the actual entry year.
*In M2 I’d like to carry out an independent project and defend the results.|Match your goal to the published pathway.
I want stronger foundations in probability and distributed algorithms so I can reason about failure rates and coordination.|Identify a specific concept.
*Comparing two recovery strategies showed me how difficult it is to separate the effect of a design change from normal traffic variation.|Use a real incident without client details.
Certifications help me use particular tools. A degree would give me more practice designing experiments and defending conclusions.|Mention one tool and one research skill.
I like the idea of testing an assumption against data and changing my mind if the results disagree.|Give a testable assumption.
I’d narrow the problem to one observable outcome, check the available data and discuss feasibility with a supervisor.|State a manageable question.
I’d aim to handle the core modules confidently, join a study group and identify a feasible project question.|Include one measurable milestone.
I’d focus on probability, especially distributions and confidence intervals for measurements of service latency.|Connect mathematics to a measurement.
I’d reserve weekly research blocks and use coursework to build the skills my project needs.|Explain how deadlines change the plan.
I’d read the abstract and figures first, write down the research question and then work through the method and limitations.|Describe how you would check understanding.
I’d identify the missing learning objective and ask which available module or supervised project covers it.|Verify elective availability.
I’d judge it by whether I can design a study, defend my assumptions and use the results to make a better engineering decision.|Give an observable outcome.
*I’m applying for a master’s in computing, with a focus on how distributed services behave under failure.|Open with the official university, programme, track and entry year from your application.
*What interests me is the connection between advanced systems coursework and supervised research. I want to test recovery strategies under load.|Name one confirmed module and one project opportunity.
*Distributed systems would build on my infrastructure experience, and research methods would help me test design decisions.|Use two exact catalogue titles.
*In a distributed systems course I’d expect to study how several machines coordinate even when messages arrive late.|Explain a listed learning outcome in plain language.
*The mathematical modelling component would stretch me most because I usually work with measurements from running services.|Check the module exists.
*The requirements I’d highlight are prior computing study and the specified language level.|Quote the published requirements accurately.
*I can map the computing requirements to my transcript and provide separate evidence for language proficiency.|Pair each requirement with an actual document.
*I’m interested in groups studying dependable systems because their work connects to service recovery.|Name a verified lab and current project.
*I’m interested in research on service recovery, but I haven’t read enough of that department’s work to claim a specific finding.|If you have read a paper, give its exact title, method and conclusion.
I’d ask whether the same result holds when failures are correlated across several services.|Anchor your question in a limitation of the actual study.
*I’m targeting English-taught study and learning French for daily life.|State the confirmed teaching language, including any bilingual modules.
*I can explain which language document I provided and when it was issued.|Give the actual document and result. Distinguish pending evidence.
*I’m preparing for both individual assessments and project work.|Check the assessment breakdown before citing it.
*My intended sequence is to build the foundations first, specialise and then use those skills in a project.|Use the actual semester structure.
*I’d prefer a research thesis if that option is offered because I want experience evaluating a systems question.|Confirm compulsory and elective components.
*My main argument is that infrastructure work gave me questions I now want to investigate academically.|Check the submitted letter for the exact argument.
*My choices share a focus on reliable computing systems, even where the courses approach that goal differently.|Compare two applications by name.
*My first choice puts more emphasis on systems research. My second gives me a broader range of applied options.|Use one verified difference per course.
*I’ve focused on practical questions about getting to campus and finding housing within budget.|Name the actual campus, city and one verified local detail.
How do students usually find a supervisor for a project involving distributed systems?|Avoid asking something clearly answered in the prospectus.
I manage cloud infrastructure, automate deployments and help keep applications reliable. For example, I check whether a release is healthy before it reaches more users.|Start with your scope and one real responsibility.
*My employer builds technology for healthcare applications. My role focuses on the infrastructure behind those services.|Check the company’s public description.
*I use written handovers to explain what changed, what’s unresolved and who owns the next step.|Use a genuine example of coordination.
In practice I help the team release software safely and recover quickly when something goes wrong.|Explain what you personally own.
*At a high level, requests reach an application service which reads from a database. I monitor how releases affect errors and latency.|Omit customer names and internal addresses.
*I replaced a manual release step with a repeatable check so the team could spot a failed deployment earlier.|Give a measured improvement only if recorded.
*I compared errors before and after a release and helped isolate the change that needed reverting.|Separate your own contribution from the team’s.
I’d restrict access by role, keep sensitive fields out of logs and review who can retrieve production data.|Explain one control in practical terms.
*I worked as a penetration testing consultant. I assessed authorised systems and explained the findings to clients.|Use the exact role and dates from your employment record.
*I wanted to move from reviewing systems at a point in time to helping run them throughout their lifecycle.|Give a positive reason for the transition.
*Freelancing taught me to clarify scope and agree on deliverables before starting work.|Give a client-safe example.
*My certifications show structured study of specific tools. I can also explain where I’ve applied those skills at work.|Use only current, documented credentials.
*We disagreed about a rollout. We agreed on a small trial and used its results to decide how to proceed.|Explain what you learned from the other person.
I’d show my enrolment dates alongside employment records and explain my actual working hours.|Make overlapping dates easy to follow.
*Full-time study would take priority. I would confirm any leave or departure arrangements with my employer before starting.|State what is agreed and what is pending.
Cloud computing lets me use computing resources over a network when I need them, like renting a server for a busy period.|Use one everyday example.
Scaling up gives one machine more capacity. Scaling out adds more machines and distributes work between them.|Mention how shared state affects scaling out.
I automate frequent, repeatable tasks where mistakes are costly and where I can test the result reliably.|Give an example you would leave manual.
I keep the previous version available and make sure it can still use the current data format. I also test the rollback.|Mention database compatibility.
During a network partition a service may reject some requests to preserve a single consistent view, or accept updates that temporarily disagree.|Use a concrete example like booking a seat.
I’d add an independent replica and test whether traffic actually moves to it when the original fails.|Mention shared dependencies.
Repeating the same request has the same intended effect as doing it once. Setting a quantity to three is an example.|Contrast it with adding three.
I’d measure the fraction of valid requests that succeed within a defined time over a month.|Define success from the user’s perspective.
Containers usually share a host kernel. Virtual machines run their own guest operating systems, which changes overhead and isolation.|Explain why the distinction matters.
How does moving a database farther from an application affect the slowest one percent of requests under the same workload?|Define what stays constant.
A reporting service should be able to read the records it needs without being able to delete them.|Specify who needs which permission.
Authentication checks who you are. Authorization decides what you can do, such as whether you can approve a payment.|Use one example for both.
I’d separate systems into zones and allow only the communication required between them, like an application reaching its database.|Explain the boundary.
DNS lets software look up records for a name, such as the address a browser should connect to.|Mention caching if asked.
I’d avoid collecting secrets, mask sensitive fields and restrict access and retention.|Start with data minimisation.
I check who receives access, which actions are allowed, which resources are covered and whether the conditions match the job.|Give one example of an unnecessary permission.
It starts with written permission and a defined scope. I’d agree on safety limits and report findings privately with suggested fixes.|Emphasise authorisation and responsible reporting.
They influence what data we collect, where it is processed and how we handle access and deletion.|Give a practical design consequence.
I’d explain the business impact, how likely it seems and what we could do about it at different costs.|Lead with the decision needed.
I’d like to understand how congestion and retries interact when services depend on one another.|Give a measurable question.
*I’ve explored anomaly detection, particularly how to tell an incident from an ordinary traffic spike.|Distinguish reading from implementing a model.
Supervised learning uses labelled examples. Unsupervised learning looks for patterns such as groups in unlabelled data.|Give one task for each.
A model overfits when it learns quirks of its training data and performs poorly on new examples.|Describe a train versus validation gap.
I use validation data to choose the model. I reserve test data for a final estimate after those choices are fixed.|Explain why repeated tuning on the test set is misleading.
If one in a hundred events is a failure, always predicting success gets 99 percent accuracy and misses every failure.|Mention recall and false alarms.
A baseline is a simple reference result. I’d compare a detector against a fixed threshold before claiming an improvement.|Use identical evaluation data.
I’d train on earlier data, test on later incidents and compare missed incidents, false alarms and detection delay.|Avoid future information in training.
Testing only during quiet periods could make a detector look better than it really is.|Describe how to sample busy periods too.
*My strongest evidence is practical engineering work. I’d distinguish that from any supervised academic research I can document.|Do not describe routine work as a publication.
I’d record the code version, input data, environment, parameters and steps, then ask someone else to rerun the study.|Explain how you handle restricted data.
*I plan to fund my studies from my own savings, built through professional work.|Identify your actual source and supporting records.
*I base my budget on the available balance on my most recent dated statement. I keep past earnings separate.|Give the verified amount, currency and date privately. Never guess.
*I saved part of my freelance income and salary over time. I can explain the sequence using payment records.|Connect each source to a dated deposit.
*I’d match salary payments with payslips and freelance receipts with corresponding bank entries.|Only list evidence you actually have.
*I’d identify the payer, date and purpose and match the transfer to the supporting record.|Explain the real source without inventing a story.
*I distinguish payments with receipts from charges I still need to cover.|State paid amounts only from receipts.
*I use the programme’s fee notice to separate tuition from any additional charges.|Give the confirmed amount for your intake and fee status.
*I added rent, utilities, food, transport and regular personal costs, then kept one-off expenses separate.|Use figures specific to the city.
*I’d compare current listings within commuting distance and check whether they include utilities.|Use dated listings and account for deposits.
I’d recalculate the budget at a less favourable rate and check whether my reserve still covers the difference.|Explain a real contingency amount if available.
*I’d use a separate emergency reserve before cutting essential study expenses.|Only claim an existing reserve if documented.
*I’d budget both years separately and check how much remains after the first year’s fees and living costs.|Explain any uncovered amount honestly.
*I separate funds available today from money I might earn later. I don’t include potential earnings in my current balance.|Be direct about any dependence on future work.
*I’d compare my existing funding with the full study budget before committing to the programme.|State whether there is a gap.
I’d review the budget and seek confirmed funding before proceeding. I’d consider deferring if the gap remained.|Avoid promises about unconfirmed jobs.
*I’m looking for housing within a manageable commute of campus and within my monthly budget.|Name the actual area and booking status.
*I’m still comparing options. A listing I’ve saved is only a possible place to stay.|Give your real status and any confirmed evidence.
*I’d check the journey from the proposed address to the teaching campus at class time.|Use the actual route, transfers and travel time.
I’d check other student residences and short-term accommodation while continuing the search.|Identify one affordable backup.
*The central document would be my admission letter, supported by my academic record and study plan.|Name only documents actually issued.
*I’d plan around the confirmed orientation date and allow time to settle in.|Distinguish tentative travel from a booking.
I’d settle into housing, check my route to campus and complete the university’s arrival steps.|Put urgent appointments first.
*I’m keeping travel and long-term housing plans provisional until my place is confirmed.|Separate plans from completed arrangements.
I’d check France-Visas and the instructions for my place of application before preparing my documents.|Verify the current official checklist.
I’d prepare short phrases before appointments and ask people to repeat key details slowly.|Practise saying Pouvez-vous répéter, s’il vous plaît ?
I’d like to work on dependable cloud systems and apply research methods to reliability problems in engineering teams.|Give a role and a concrete problem.
I’d like to lead design decisions and mentor engineers while staying involved in reliability work.|Describe responsibilities instead of a title alone.
*I could use the research methods to help teams in Bangladesh evaluate reliability before investing in new infrastructure.|Connect to a genuine career intention.
I could help a local service identify why users experience slow responses and test improvements within its budget.|Name a sector you know.
*I’m open to doctoral study if my master’s project leads to a question worth pursuing.|State your actual preference and uncertainty.
I’d investigate whether recovery policies can adapt to changing workloads without creating extra failures.|Explain why the problem needs sustained research.
I’d judge whether I prefer investigating open questions or applying results directly in a product team.|Give a decision point.
I’d look for engineering work where I could still run experiments and measure reliability improvements.|Offer a realistic alternative.
*My professional aim is to work on reliable computing systems. I’m still evaluating the best setting for that work.|Give your actual plans without rehearsing a claim you don’t believe.
My work has taught me how to operate services. The degree would help me explain and evaluate the design decisions behind them.|Show progression.
*I’m studying beginner French. I can introduce myself and I’m working towards A1.|Distinguish a learning goal from a certificate.
I’m aiming for an hour a day. I’ll listen to short dialogues, record replies and write messages from memory.|Give a weekly review example.
I’d prepare the documents and phrases beforehand and ask for written confirmation of anything I didn’t understand.|Practise asking for clarification.
I’d join a regular study group or language exchange so I’d see familiar people each week.|Choose a practical first step.
I’d check what the other person meant, explain my intention and apologise if I caused offence.|Use a real example if possible.
*My applications share one theme. I want to understand how to build services that continue working under pressure.|Connect each choice to the theme.
I’m at a point where practical experience has helped me identify specific questions. I want time and supervision to investigate them properly.|Explain what makes the opportunity cost worthwhile.
*I reviewed the feedback I actually received and separated it from my own guesses about the decision.|Correct the premise if there was no rejection.
*I’ve compared study options, but considering a country and submitting an application are different steps.|Answer yes or no and give the accurate status.
*I use AI to practise questions and identify unclear explanations. I check factual statements against my own records.|Describe all actual uses and follow institutional rules.
*I can explain my interest in reliability by walking through a deployment decision and what I learned from it.|Use a claim actually in your letter.
*I’ve broken the plan into academic preparation, language practice and a budget that I can check against documents.|Name a remaining risk and how you’ll address it.
I’d ask for feedback where possible, strengthen the weakest part of my application and reconsider programme fit.|Give an alternative use of the year.
I’d read the decision carefully and check official guidance about my options before making further plans.|Avoid speculating about a decision.
I bring practical experience and a clear question about reliable systems. I’m ready to examine my assumptions and share what I learn with classmates.|Keep the close under thirty seconds.
*Je m’appelle Alex.|Use your own name. Je m’appelle means my name is.
*J’habite à Dhaka.|Use à before your city.
*Je viens du Bangladesh.|Use du for Bangladesh.
*Je travaille dans l’informatique.|Say what you do in one short phrase.
*J’ai étudié l’informatique.|Use j’ai étudié for completed studies.
Je veux étudier en France pour approfondir mes connaissances en informatique.|Pause after France. Explain one reason.
*Je parle un peu français. J’apprends tous les jours.|Describe your actual level.
*J’aime les systèmes distribués.|Name your own specialisation.
*Je voudrais faire un master en informatique.|Je voudrais expresses a polite wish.
Oui, comment se passent les travaux en groupe ?|Ask how group work is organised.
`
  .trim()
  .split("\n");

export function interviewExample(index: number) {
  const [answer, tip] = rows[index].split("|");
  return {
    answer: answer.replace(/^\*/, ""),
    tip,
    check: answer.startsWith("*"),
  };
}
export const exampleCount = rows.length;
