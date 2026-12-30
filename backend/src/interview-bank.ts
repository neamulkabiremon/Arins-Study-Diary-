// Fixed question IDs preserve review history. Append new material instead of reordering.
const sections = [
  [
    "Introduction",
    "Introduce yourself? Where did you grow up? How has living in your current city changed you? What do you do now? What academic achievement matters most to you? What is one strength you can demonstrate? What are you working to improve? How did you manage competing responsibilities? What first drew you to computing? What would you like me to remember about you?",
  ],
  [
    "Why France",
    "Why France? Why study abroad at this point? What can France offer your academic plans? What French academic work have you explored? Why prefer a public university? Why an English-taught programme in France? Why not continue your studies in Bangladesh? What distinguishes your choice from another country? What personal experience shaped your view of France? What academic opportunities matter more than location? How did you research the French higher education system? What expectations might be difficult to meet? How will you adjust to a different teaching style? What would you contribute to a French campus? What would still attract you if costs were equal everywhere?",
  ],
  [
    "Academic history",
    "Walk me through your education since secondary school? When did you complete your HSC? Which qualification supports this application? How would you explain your grading scale? Which modules prepared you best for a master’s? Which course challenged you most? Explain a discrete mathematics concept you used? Tell me about a programming assignment you completed? What did you learn from operating systems? How did you apply database concepts? What part of your transcript needs explanation? Which prerequisites are missing from your background? How did you prepare for assessments? How can you demonstrate academic writing ability? How would a former instructor describe your work?",
  ],
  [
    "Degree and study format",
    "How was your bachelor’s programme delivered? How did you interact with instructors? Describe a typical week during the degree? How were your examinations supervised? What made you choose that institution? How would you document its accreditation during your studies? What evidence confirms your language of instruction? How would you demonstrate independent work? How will you transition to an in-person classroom? What would you do if a programme requests a separate recognition assessment?",
  ],
  [
    "Academic transition",
    "What was your earlier field of study? Why did you change direction? What made that decision difficult? When did you discontinue the earlier programme? How have you documented incomplete studies? What did your earlier studies teach you about communication? Were any credits transferred? Why did you not finish the first programme? How did you test your interest in computer science? What makes you confident you will complete this programme?",
  ],
  [
    "Master’s motivation",
    "Why do you need a master’s degree? Why now rather than after more employment? Why begin in M1? What do you expect to accomplish in M2? Which theoretical foundations do you lack? Which professional problem exposed this gap? What can a degree offer beyond certifications? What makes a research-based course attractive? How would you choose a dissertation topic? What would a successful first semester look like? Which mathematical skills must you strengthen? How do you plan to balance coursework and research? How would you handle an unfamiliar research paper? What is your alternative if a desired module is unavailable? How will you measure whether the degree was worthwhile?",
  ],
  [
    "University interview",
    "Which university and exact programme are you discussing today? Why this programme specifically? Which two modules connect to your background? Describe one module in your own words? Which module will stretch you most? What are the published prerequisites? How do you meet each prerequisite? Which laboratory interests you and why? Which research paper from the department did you read? What question would you ask its author? What is the programme’s teaching language? What evidence of language proficiency have you supplied? What do you know about assessment methods? How is the curriculum structured across semesters? Does the programme offer a placement or thesis? What did you say in your motivation letter? How do your other applications fit the same plan? What distinguishes your first and second choices? What do you know about the university’s city? What question would you ask the admissions panel?",
  ],
  [
    "Professional experience",
    "Describe your current responsibilities? What does your employer do? How do you work across time zones? What does your job title mean in practice? Walk me through a system you maintain without sharing confidential details? Tell me about a deployment you improved? Describe a reliability problem and your contribution? How do you protect sensitive customer information? What was your previous role? Why did you change roles? What did freelance work teach you? What do professional certifications demonstrate? Describe a disagreement with a colleague? How would you document employment alongside studies? What will happen to your job during full-time study?",
  ],
  [
    "Cloud and distributed systems",
    "Explain cloud computing without jargon? What is the difference between scaling up and scaling out? How do you decide what to automate? What makes a deployment reversible? Describe a trade-off between consistency and availability? How would you reduce a single point of failure? What makes an operation idempotent? How would you measure service reliability? Compare containers and virtual machines? What research question could emerge from cloud migration?",
  ],
  [
    "Security and networking",
    "Explain least privilege with a workplace example? What is the difference between authentication and authorization? How would you explain network segmentation? What is the role of DNS? How would you protect sensitive logs? How do you review a cloud access policy? What does a responsible security assessment involve? How do privacy obligations influence architecture? How would you communicate risk to management? Which networking topic would you like to study further?",
  ],
  [
    "AI and research",
    "Which machine learning topic have you studied? How does supervised learning differ from unsupervised learning? What is overfitting? Why separate validation and test data? When is accuracy a poor evaluation metric? What is a baseline in an experiment? How would you test an infrastructure anomaly detector? What could bias your results? What research experience can you document? How would you make an experiment reproducible?",
  ],
  [
    "Finance",
    "Who will fund your studies? What is your verified available balance today? How did you accumulate these funds? What documents support the source of savings? How would you explain a recent large deposit? Which costs have already been paid? What tuition amount has the institution confirmed? How did you estimate monthly expenses? What is your housing budget based on? What happens if exchange rates change? How would you cover an unexpected expense? How will you fund the second year? Which funds depend on future income? How would you manage without working during your studies? What would you do if your funding fell short?",
  ],
  [
    "Visa and accommodation",
    "Where do you intend to live? What accommodation evidence do you actually have? How far is the proposed housing from campus? What is your backup if housing is unavailable? What documents support your travel purpose? How did you establish your planned arrival date? How will you manage your first week? What arrangements depend on receiving admission? How will you verify current visa instructions? How will you manage daily communication in French?",
  ],
  [
    "Career and doctoral study",
    "What are your short-term goals after graduation? What responsibilities do you want in five years? How does this degree support your plans in Bangladesh? How could your skills benefit a local organization? Are you considering doctoral study? Which question might justify a PhD? How will you choose between research and industry? What if you do not obtain a research position? What are your genuine intentions after your studies? How does the degree complement your existing career?",
  ],
  [
    "Integration",
    "What is your current French level? How will you practise French each week? How will you handle an administrative appointment in French? What would you do if you felt isolated? How would you resolve a cultural misunderstanding?",
  ],
  [
    "Challenge",
    "Your application looks broad. What connects your choices? Why take time away from a successful career? What did you learn from previous rejections? Have you considered or applied to another country? How did you use AI in preparing your application? Can you defend a claim from your motivation letter? Why should we believe your study plan is realistic? What if no university admits you? What would you do after a visa refusal? Why should we recommend your application?",
  ],
  [
    "French A1",
    "Comment vous appelez-vous ? Où habitez-vous ? D’où venez-vous ? Que faites-vous dans la vie ? Qu’avez-vous étudié ? Pourquoi voulez-vous étudier en France ? Parlez-vous français ? Quelle spécialité aimez-vous ? Quels sont vos projets ? Avez-vous une question ?",
  ],
];
export const interviewBank = sections.flatMap(([category, questions]) =>
  questions
    .split("?")
    .slice(0, -1)
    .map((q) => ({ category, q: q.trim() + "?" })),
);
