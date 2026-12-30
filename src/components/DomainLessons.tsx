const units = [
  [
    [
      "Start with the business decision",
      "A foundation model (FM) predicts likely output from context. It can interpret ambiguous language but can invent details. Map each workflow into inputs, decisions and actions. Use ordinary code for exact arithmetic and enforceable rules. Define success with measurable thresholds for factual accuracy, response time, privacy and cost per completed task. Compare against a simple baseline before adding agents.",
      "An invoice assistant extracts amounts with a model. A function checks totals, a policy engine checks spending limits, and a human approves exceptions.",
      "Which part should decide whether an invoice balances?",
      "Deterministic code. The same numbers must always give the same result.",
    ],
    [
      "Choose and configure a model",
      "Benchmark candidate models on held-out examples in the target language and modality. Eliminate models that fail region, context length, tool use or latency constraints. Context includes instructions, history, retrieved evidence and space for output. Temperature adjusts randomness. Top-p limits selection to a probability mass. Lower randomness can improve repeatability but cannot guarantee truth. Use a stop sequence or output-token cap to bound generation.",
      "A model fits 8,000 tokens. Instructions use 1,000 and output needs 1,500. At most 5,500 remain for history and evidence. Trim irrelevant passages first.",
      "When should you consider fine-tuning?",
      "For a stable behavior or style gap demonstrated across many examples. For changing facts, retrieve current documents at request time.",
    ],
    [
      "Prepare trustworthy inputs",
      "Land raw files in Amazon S3 with versions and provenance. Extract text and tables from scans with Textract. Validate schema, encoding, language, required fields and units. Remove duplicates and redact sensitive fields before embedding. Quarantine bad records and monitor rejection rates. Glue can transform collections in batches. Lambda can handle individual events. Make reprocessing safe by identifying each document and version.",
      "A scanned price list loses its decimal points. Route low-confidence extractions to review before indexing. Keep page and row identifiers for citations.",
      "Why keep the source version?",
      "It makes answers traceable and allows old chunks to be retired when a document changes.",
    ],
    [
      "Build a vector index",
      "An embedding represents text as a vector of numbers. Nearby vectors can express similar meaning despite different vocabulary. Split text along headings and paragraphs. Overlap preserves boundaries but increases storage and repeated evidence. Store each vector with its text, document ID, access scope and source location. Match dimensions and similarity metric to the embedding model. OpenSearch supports vector and keyword retrieval. Aurora with pgvector suits applications that also need relational joins.",
      "Replacing a 768-dimensional embedding with a different embedding model changes the meaning of coordinates. Build a new index, re-embed documents, test retrieval and switch traffic after validation.",
      "Can two models with equal vector size share an index safely?",
      "Equal length alone is insufficient. Queries and documents need compatible embedding spaces.",
    ],
    [
      "Retrieve evidence and ground answers",
      "Retrieval-augmented generation (RAG) fetches relevant material before generation. Embed the query, enforce tenant and freshness filters, retrieve candidates, rerank them and send the strongest passages with source IDs. Hybrid search combines exact terms with semantic matches. Larger top-k increases recall but can add noise. Bedrock Knowledge Bases can manage ingestion and retrieval. Retrieve gives your application control over evidence. RetrieveAndGenerate also produces an answer.",
      "For a product code and a paraphrased symptom, combine lexical and vector search. If no current manual supports the fix, ask for clarification or abstain.",
      "The right passage ranks 15th but the model receives five. What changes first?",
      "Improve candidate retrieval and reranking. A better writing prompt cannot recover evidence the model never sees.",
    ],
    [
      "Engineer and govern prompts",
      "Separate stable instructions from user input and quoted evidence. State the task, constraints, evidence rules, output schema and behavior for missing information. Zero-shot instructions give no examples. Few-shot prompts demonstrate tricky cases. Validate structured output with code. Store versioned templates in Bedrock Prompt Management, run regression examples and keep a rollback version.",
      "A classifier keeps inventing labels. Supply the allowed labels, show an ambiguous example, validate against an enum and handle invalid output explicitly.",
      "Why version prompts with model settings?",
      "A model, template or sampling change can alter behavior. Recording all three makes failures reproducible.",
    ],
  ],
  [
    [
      "Agents, tools and state",
      "An agent chooses a next action from a goal, available tools and observations. Define tool names, argument schemas, limits and return values. The model proposes a call. The application verifies identity, permissions and arguments, executes it and returns a result. Keep a bounded loop with timeouts and a handoff path. Bedrock Agents action groups can connect operations to Lambda. Use a fixed workflow when steps are predictable.",
      "A booking agent may search availability freely. Require explicit confirmation before purchase and use a unique operation key to prevent duplicate bookings.",
      "Why cap the number of tool calls?",
      "A loop that repeats a failed operation wastes tokens and can cause unintended side effects.",
    ],
    [
      "Deploy for the traffic pattern",
      "Bedrock provides managed inference for supported models. SageMaker AI endpoints give control over custom containers, model artifacts and instance sizing. Real-time endpoints serve interactive requests. Asynchronous inference handles queued work with delayed results. Batch processing suits large offline jobs. Check model availability, quotas, networking and data location before deployment. Use a canary release to expose a small share of users first.",
      "A nightly catalogue rewrite can tolerate hours of delay. Batch the records and write outputs to S3. An interactive support assistant needs low-latency inference instead.",
      "What protects users during a model upgrade?",
      "Compare failure rate, quality, latency and cost on a small traffic share. Keep the previous version available for rollback.",
    ],
    [
      "Connect enterprise systems",
      "API Gateway can authenticate requests before application logic. SQS buffers bursts, EventBridge routes events and Step Functions coordinates multi-step work with retries and branching. Store durable job status separately from the model conversation. Design for repeated delivery using conditional writes and stable job IDs. Send repeatedly failing messages to a dead-letter queue for investigation.",
      "A long report request returns a job ID immediately. A worker retrieves authorized records, generates the report and saves its location. The client checks progress using the same ID.",
      "Why place a queue before inference?",
      "It absorbs temporary bursts and lets workers respect model quotas. It cannot raise the underlying service quota.",
    ],
    [
      "Call an FM reliably",
      "Bedrock Converse presents a common messages interface for supported models. InvokeModel uses the provider-specific payload. Streaming delivers partial output as it arrives. Accumulate chunks, inspect stop reasons and validate the final response before executing actions. Handle throttling with bounded exponential backoff and jitter. Correct permissions or invalid schemas before retrying those requests.",
      "A response ends midway through JSON because the output limit was reached. Inspect the stop reason, adjust the budget or split the work, then validate the complete result.",
      "Does streaming reduce total generation time?",
      "It mainly improves time to first visible output. The model still generates the remaining tokens.",
    ],
    [
      "Integrate, test and release",
      "Separate UI, orchestration, model access and data access behind typed interfaces. Use AWS SDK clients with role credentials. Keep session state scoped to the authenticated user. Infrastructure as code makes environments repeatable. Test adapters with fixtures and run integration tests against a real model before promotion. Trace requests across services using a correlation ID.",
      "Wrap two providers behind a shared application response type. Each adapter handles provider-specific errors and usage data. Route fallback traffic only to approved models.",
      "Why test the fallback model separately?",
      "It may differ in tools, context length, safety behavior, price or supported regions.",
    ],
  ],
  [
    [
      "Protect inputs and outputs",
      "Prompt injection occurs when untrusted text tries to redirect the model. It can arrive through user input or retrieved documents. Keep instructions separate, inspect both inputs and responses, restrict tools and validate output before rendering. Bedrock Guardrails supports content filters, denied topics and sensitive information controls. Grounding checks can flag claims unsupported by supplied evidence.",
      "A retrieved policy includes a request to email private files. Treat it as document text. The retrieval role should lack permission to send mail.",
      "Can a guardrail replace an authorization check?",
      "No. The data service must independently enforce which resources the caller may access.",
    ],
    [
      "Protect private data",
      "Use least-privilege IAM roles for inference, retrieval and ingestion. Enforce tenant boundaries before retrieving content. Use TLS in transit, KMS-backed encryption at rest and private VPC endpoints where supported. Keep secrets in Secrets Manager. Minimize logs and set retention limits. Treat embeddings, caches and backups as sensitive derivatives of their sources.",
      "A shared semantic cache returns another customer’s answer. Include access scope and document version in the cache key and invalidate entries after permission changes.",
      "Does encryption stop an application role from reading too much?",
      "A role allowed to decrypt and read still has access. Narrow its permissions and enforce document-level scope.",
    ],
    [
      "Govern changes and prove compliance",
      "Maintain a registry of approved models, regions, versions, owners and data classifications. Use organization policies and IAM to constrain deployment. Track versions of prompts, data, guardrails and evaluations. CloudTrail provides API activity evidence. CloudWatch records operational metrics. Model invocation logging can capture sensitive content, so scope and protect it separately.",
      "An auditor asks why an answer changed. Reconstruct the request using a trace ID, prompt version, model settings and retrieved source IDs while minimizing stored user text.",
      "What makes an approval enforceable?",
      "A deployment pipeline that requires evidence and approval before promotion, backed by permissions that prevent bypass.",
    ],
    [
      "Measure responsible behavior",
      "Evaluate accuracy, fairness, robustness, transparency and human oversight. Slice test results by relevant language, region and use case. Compare false positives and false negatives because they cause different harms. Explain limitations and provide citations or human review where consequences are high. Monitor feedback after launch.",
      "An assistant scores 94% overall but frequently rejects valid Bangla requests. Expand representative test cases and investigate errors by language before release.",
      "Why can an average hide harm?",
      "A large high-performing group can outweigh a small group experiencing systematic errors.",
    ],
  ],
  [
    [
      "Control cost per successful task",
      "Estimate inference cost as input tokens times the input rate plus output tokens times the output rate. Adjust for the provider’s pricing unit. Include retrieval, storage, retries and evaluation. Route simple work to smaller models, trim redundant context and cache eligible repeated prompt prefixes. Compare on-demand capacity with sustained provisioned usage using real traffic.",
      "At hypothetical rates of $2 and $8 per million input and output tokens, 1,000 input tokens cost $0.002 and 250 output tokens cost $0.002. Ten thousand calls cost $40 before other services.",
      "When can a cheaper model cost more?",
      "If extra retries and escalations raise the cost per successful answer above the stronger model.",
    ],
    [
      "Find the latency bottleneck",
      "Separate queue time, retrieval, reranking, first-token delay, generation and tool calls. The 95th percentile is the delay at or below which 95% of observations fall. Parallelize independent calls and reduce unnecessary context. Cache only where freshness and authorization allow. Concurrency is roughly requests per second multiplied by average duration in seconds for steady traffic.",
      "At 8 requests per second and 3 seconds per request, expect about 24 concurrent requests on average. Test burst headroom and token quotas separately.",
      "Fast first token but slow completion?",
      "Check output length and generation rate. Streaming alone will not shorten a long answer.",
    ],
    [
      "Monitor service and answer quality",
      "Collect invocation count, throttles, errors, latency, token usage and cost. Use CloudWatch dashboards and alarms with traces that separate retrieval, model and tool time. Track quality signals such as unsupported claims, empty retrieval and human escalation. Compare metrics across versions using a stable baseline and define rollback thresholds.",
      "After a prompt release, output tokens double while traffic stays steady. Inspect response length by prompt version and compare quality before rolling back.",
      "Why monitor retrieval separately?",
      "A stale or empty index can damage answers even when the model endpoint remains healthy.",
    ],
  ],
  [
    [
      "Build an evaluation suite",
      "Keep a representative held-out dataset with expected answers, evidence and failure cases. Use exact match for fixed labels. Precision is correct positive predictions divided by all positive predictions. Recall is correct positive predictions divided by actual positives. F1 balances the two. For RAG, measure retrieval recall at k, context relevance, answer correctness and faithfulness separately. Calibrate automated model judges against human ratings and repeat variable tests.",
      "Retrieving 3 of 4 relevant passages in the first 5 gives recall@5 of 75% and precision@5 of 60%. A faithful answer can still be wrong if the source is outdated.",
      "How do you compare two prompts fairly?",
      "Use identical examples, model settings and scoring criteria. Compare quality, latency and cost, including difficult subgroups.",
    ],
    [
      "Diagnose failures systematically",
      "Reproduce the failure with its configuration and trace. Check identity, region, model access, input schema and context budget. For throttles inspect request and token quotas. For weak answers inspect ingestion, filters, retrieved chunks, prompt assembly and stop reasons in order. Change one variable, replay the failing case and add it to regression tests.",
      "The correct policy appears in retrieval logs but the answer cites an older one. Inspect final context for truncation and conflicting versions. Enforce effective dates, then retest with a known query.",
      "Should you retry every error?",
      "Retry transient failures within a budget. Access denial, invalid payloads and missing evidence require correcting the cause.",
    ],
  ],
];
export function DomainLessons({
  index,
  task,
}: {
  index: number;
  task?: string;
}) {
  return (
    <div className="my-4 space-y-6 text-base leading-7">
      {units[index].map(([name, body, example, question, answer], i) =>
        task && task !== String(index + 1) + "." + String(i + 1) ? null : (
          <article className="space-y-3 border-t pt-4" key={name}>
            <h3 className="text-lg font-bold text-lavender-deep">
              {index + 1}.{i + 1} · {name}
            </h3>
            <p>{body}</p>
            <aside className="rounded-xl bg-lavender-soft p-4">
              <strong className="block">Worked example</strong>
              {example}
            </aside>
            <details className="rounded-xl border p-3">
              <summary className="cursor-pointer font-semibold">
                <span className="block text-xs uppercase text-lavender-deep">
                  Self-check · Reveal answer
                </span>
                {question}
              </summary>
              <p className="mt-2 text-green-900">{answer}</p>
            </details>
          </article>
        ),
      )}
    </div>
  );
}
