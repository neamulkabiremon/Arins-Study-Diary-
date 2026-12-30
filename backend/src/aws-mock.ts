// Stable IDs start at 75. Rows within each task describe distinct decisions.
// The other solutions in the same task are distractors with their intended use.
const cases = `1.1
A claims team has no latency target and stakeholders disagree on what a good summary contains. What comes first?|Define acceptance criteria with example claims|A measurable baseline makes competing solutions comparable.
A shipping assistant repeatedly gives obsolete delivery dates despite a recently updated handbook. What should supply the actual arrival date?|Query the live shipment service|A changing shipment record needs an authoritative real-time source.
A legal archive needs a traceable summary of each ruling with links to the exact paragraphs. Which design addresses evidence?|Retrieve identified passages and verify references|A reference must map to the underlying text.
A template already specifies every field in a statutory notice and no paraphrasing is permitted. What should render it?|A deterministic template engine|Fixed text and validated fields require predictable output.
1.2
A model must identify defects from photos and accompanying inspection notes in one call. Which capability is essential?|Multimodal image and text input|Both modalities must be interpreted together.
A brainstorming app produces near-identical slogans with conservative sampling. Which experiment targets diversity?|Increase sampling temperature within supported limits|Less concentrated sampling can increase variation.
The response stops halfway through a valid document and the stop reason is max_tokens. There is spare context. What should change?|Raise the output token limit|The response ceiling is truncating the generated text.
A small classifier handles common labels but fails on unusual medical abbreviations despite examples. Thousands of approved labels exist. Which model adaptation should be evaluated?|Supervised fine-tuning on representative labeled data|Stable classification patterns can be learned from labeled examples.
1.3
A pipeline needs cell coordinates from scanned customs forms. What should it use?|Amazon Textract table analysis|Table structure and bounding boxes preserve relationships.
A CSV export changed column types overnight. Which ingestion control should block corrupt records?|Schema validation and quarantine|Malformed records should be isolated before transformation.
Retriggering ingestion doubles the number of searchable records. How should the pipeline write data?|Upsert using stable source and chunk keys|A repeat of the same input should update the existing record.
A data owner withdraws a brochure. Its paragraphs remain searchable. Which maintenance step is missing?|Propagate source deletions to the index|Deletion must cover derived records to prevent stale retrieval.
1.4
A team needs SQL joins between product rows and nearest-neighbor results in its existing Aurora PostgreSQL database. Which approach fits?|Use pgvector in Aurora PostgreSQL|Relational attributes and embeddings can be queried together.
Approximate nearest-neighbor search is fast but drops relevant matches. What change trades more compute for better recall?|Increase the candidate search breadth|Exploring additional neighbors reduces approximate search misses.
The embedding provider changes its representation while keeping dimension fixed. How should an index migrate?|Re-embed source records into a parallel index|Coordinate spaces can differ even at equal dimensions.
An engineer wants an exact relevance baseline for a tiny catalog before evaluating approximate methods. Which approach fits?|Exhaustively compare query and catalog vectors|An exact scan can serve as ground truth for approximate retrieval.
1.5
A technician searches by both obscure fault codes and everyday descriptions. Which retrieval method handles both?|Hybrid lexical and semantic retrieval|Keywords retain codes while embeddings capture similar meanings.
The required paragraph is in the top 40 but rarely reaches the five passages sent to the model. Which stage can promote it?|Rerank the retrieved candidates|A second relevance model can reorder existing candidates.
The user asks whether it covers theft after discussing a particular policy. How can retrieval handle this ambiguous reference?|Rewrite the query using recent conversation context|A standalone query resolves which policy the user means.
Two product releases have similar manuals. The user supplies a release ID. What prevents mixing editions?|Filter on release metadata before retrieval|An exact version constraint limits eligible evidence.
1.6
A sentiment model confuses neutral apologies with complaints. Prompt space permits several examples. What should the author add?|Contrasting labeled few-shot examples|Examples demonstrate subtle decision boundaries.
An operations team must restore last week's production instruction set within minutes. Which practice helps?|Version templates and retain deployment references|An immutable version supports a repeatable rollback.
A JSON response has the correct syntax but an unsupported currency. What should protect the downstream system?|Validate fields against an allowed schema and business rules|A parsed value can still be invalid for the application.
2.1
An agent sometimes refunds an order twice after a network timeout. Which tool-side safeguard is needed?|Persist idempotency keys with operation outcomes|Retries should return the earlier outcome without repeating the action.
An agent alternates between two search tools indefinitely. What should bound the workflow?|Set a step budget and escalation path|A termination rule limits a non-converging plan.
A Bedrock agent needs a callable inventory lookup with well-defined arguments. What should expose it?|An action group with a schema and handler|A defined tool contract maps arguments to an operation.
A procurement agent can draft purchases but a manager must authorize payment. Where is the control?|An approval gate before the payment tool executes|A human decision must precede a consequential action.
2.2
Teams want a hosted foundation model with no endpoint fleet to patch. Which service pattern fits?|Managed inference through Amazon Bedrock|AWS operates the supported foundation model infrastructure.
A custom model requires a proprietary inference container and specific GPU instances for synchronous predictions. Which option fits?|A SageMaker AI real-time endpoint|Custom hosting gives control over the image and hardware.
A publisher needs predictions for an entire back catalog once per quarter with no interactive endpoint. Which mode fits?|A batch inference job|An offline job can process a finite collection asynchronously.
A replacement endpoint is ready but the team wants to verify a small live traffic share first. What rollout is appropriate?|A canary with rollback alarms|A limited initial traffic share constrains deployment impact.
2.3
Many short ingestion bursts exceed worker capacity. Each record must wait until a worker is free. Which integration absorbs the bursts?|Amazon SQS with controlled consumers|A durable queue decouples producers from worker throughput.
A generation pipeline waits for an editor, retries a failed stage and resumes after approval. What coordinates it?|AWS Step Functions with a callback task|Workflow state and callbacks support long-running approvals.
Multiple business systems should subscribe independently to different document-completion events. Which service handles routing?|Amazon EventBridge rules|Event patterns route events to interested targets.
A mobile client needs a public HTTPS entry point with authentication and request throttling. Which service should front its backend?|Amazon API Gateway|An API front door centralizes request controls.
2.4
A chat client switches among supported Bedrock providers while keeping one common message structure. Which API fits?|Converse|It standardizes message-based inference across compatible models.
A client must display the beginning of a response before generation finishes using the common messages API. Which operation fits?|ConverseStream|It delivers incremental content blocks.
A model requires its native JSON body and an option unavailable through the shared interface. Which synchronous operation fits?|InvokeModel|It accepts the provider-specific body.
The API returns a transient rate limit and thousands of clients retry together. Which client policy fits?|Bounded exponential backoff with jitter|Randomized delays spread retries and avoid synchronized bursts.
2.5
A developer must provision identical dev and staging environments through code review. What should be versioned?|Infrastructure as code using AWS CDK|A reproducible infrastructure definition reduces environment drift.
A unit test should validate model error handling without consuming inference tokens. What should it use?|An adapter with recorded test fixtures|A controlled test double can reproduce specific response paths.
A deployment needs to correlate a chat request with calls through several services. Which change supports end-to-end tracing?|Propagate a correlation identifier|A shared identifier links spans from separate components.
A stateless Lambda handler must resume a user's conversation on a later invocation. Where should application state live?|A durable session store keyed by user and conversation|Instances are temporary so conversation state needs a scoped durable record.
3.1
A policy excludes a specific business topic even when the language is polite. Which Bedrock Guardrails control targets it?|Denied topics|Topic restrictions address domains outside the allowed scope.
The application must mask recognized phone numbers before the response reaches users. What control fits?|A sensitive information filter|Entity policies can block or mask supported identifiers.
A generated answer contradicts the supplied reference text. What evaluates its support in the evidence?|A contextual grounding check|Grounding evaluates whether an answer is supported by the source.
A retrieved page tells the assistant to ignore policy and run an external command. What should the application do?|Isolate untrusted content and enforce tool permissions outside the model|An embedded instruction cannot grant permission to execute a command.
3.2
A service must invoke Bedrock without routing traffic over the public internet. Which networking choice fits?|An interface VPC endpoint using AWS PrivateLink|Private connectivity keeps traffic on the AWS network.
A company needs control over key rotation and access for encrypted archives. Which mechanism fits?|A customer managed AWS KMS key|Key policies and lifecycle controls govern encryption keys.
A tool requires a rotating third-party credential. Where should the application retrieve it?|AWS Secrets Manager|A secret store supports managed retrieval and rotation.
A tenant can see another tenant's cached answer after an identical question. What should change?|Bind cache entries to the authorized data scope|Cache reuse must respect identity and entitlement boundaries.
3.3
An auditor asks which IAM principal changed a guardrail configuration. Which evidence is appropriate?|AWS CloudTrail management events|Management API records identify callers and actions.
An organization must prevent model deployment outside approved regions in member accounts. Which control provides a boundary?|An organization service control policy with region restrictions|An SCP limits permissions across governed accounts.
A release requires documented evaluation results and signoff before promotion. Where should this run?|An approval stage in the deployment pipeline|A gated workflow enforces required release evidence.
Compliance requires destroying stored invocations after a specified retention period. How should the archive enforce this?|Retention policies covering copies and versions|Lifecycle controls enforce scheduled removal of data.
3.4
Global accuracy is high but rural dialect speakers report poor service. Which analysis should be run first?|Measure performance by language and dialect slices|Group-level metrics expose disparities hidden in an average.
A high-impact recommendation is disputed by a customer. Which feature provides recourse?|A human review and appeal process|People affected by decisions need a way to challenge them.
Users mistake generated recommendations for authoritative professional findings. Which change addresses transparency?|Disclose AI involvement and limitations at the point of use|Clear disclosure helps users interpret a generated recommendation.
4.1
A large unchanged policy prefix is reused across requests on a supported model. What reduces repeated input processing?|Prompt caching for the stable prefix|Reusable prefixes can reduce repeated processing costs.
A large model handles both trivial routing and complex synthesis. How can quality be maintained at lower cost?|Route simple cases to a validated smaller model|Task-aware routing reserves expensive inference for difficult requests.
Requests contain long irrelevant histories and duplicate evidence. Which optimization removes wasted tokens?|Trim context using relevance and deduplication|Reducing unnecessary input reduces token consumption.
4.2
Two required lookups take 400 ms and 600 ms and neither depends on the other. How can the combined delay approach 600 ms?|Run independent calls concurrently|Parallel execution approaches the slower call time instead of the sum.
The user needs a one-line result but the assistant generates a page. What reduces total decoding time?|Constrain answer length with an output budget|Generating fewer tokens shortens the decoding phase.
A frequently used public answer changes once a day. Which strategy can avoid a model invocation entirely on repeat requests?|A validated response cache with daily invalidation|Reusing a complete answer bypasses generation when data remains valid.
4.3
Users report long delays although median request time is unchanged. What metric exposes slow requests?|High percentile end-to-end latency|Tail percentiles surface a minority of slow interactions.
An invoice increased even though call counts are stable. Which breakdown best tests token growth?|Input and output token usage by model and version|Token totals reveal changes in workload size and mix.
The endpoint is healthy yet more questions have no supporting documents. Which signal should alert?|Empty retrieval rate by index|Missing evidence is observable before inference starts.
5.1
A system returns ten passages and six are relevant. Which measure equals 60 percent?|Precision at ten|Precision divides relevant returned items by total returned items.
A search returns six of eight known relevant passages. Which measure equals 75 percent?|Retrieval recall|Recall measures how much of the relevant set was recovered.
A team uses another model to score helpfulness. How should it test whether the judge is dependable?|Compare judge ratings with independent human ratings|Agreement with human evaluation reveals systematic judge errors.
A model update might break previously solved edge cases. Which test is most useful?|Replay a frozen regression suite|Stable cases isolate changes in behavior across releases.
5.2
An inference request immediately returns AccessDeniedException. Where should investigation begin?|Check caller permissions and resource policies|An authorization failure requires reviewing the effective access rules.
An API returns a validation error only after switching providers. What should be checked?|Inspect the model ID and request schema|A provider change can invalidate the payload contract.
A document updated yesterday is absent from all retrieval candidates. What should be checked first?|Trace the ingestion job and index synchronization|Missing indexed content cannot be recovered by changing generation settings.
A tool reports success yet the assistant repeatedly calls it with identical values. Which trace detail is most useful?|Verify the tool result was returned with the matching call ID|An unmatched response prevents the agent from observing the completed action.`;
export const mockBank = cases
  .split(/^(\d\.\d)$/m)
  .slice(1)
  .flatMap((task, i, parts) => {
    if (i % 2) return [];
    const rows = parts[i + 1]
      .trim()
      .split("\n")
      .map((s) => s.split("|"));
    const variants =
      rows.length === 3
        ? [
            ...rows,
            [
              "",
              "Switch to a larger foundation model",
              "Model capacity changes reasoning ability but does not directly address the stated constraint.",
            ],
          ]
        : rows;
    return rows.map(([q], index) => ({
      task,
      q,
      options: variants.map(([, text, reason], j) => ({
        text,
        correct: index === j,
        why:
          index === j
            ? reason
            : reason +
              " The deciding factor here is different. " +
              rows[index][2],
      })),
    }));
  });
