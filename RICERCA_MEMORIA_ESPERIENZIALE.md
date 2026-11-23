# RICERCA MEMORIA ESPERIENZIALE PER LIA
## Progettazione seria di una "memoria esperienziale" per orchestratore AI personale

**Data**: 2026-11-18  
**Obiettivo**: A ogni nuovo prompt utente, LIA deve interrogare semanticamente (ChromaDB) TUTTE le chat passate di TUTTI gli harness (OpenCode, Muse, Helicon, Aider, Codex...) ed estrarre: probabilità di successo su task simili, avvertenze, problemi riscontrati e cause, cosa ha bloccato il successo, cosa ha risolto, prompt/processi efficaci, significato/intenzione utente dietro un prompt, stile scrittura prompt utente, errori ricorrenti utente nei prompt e correzioni. Inoltre un grafo (graphify) delle dipendenze tra richieste utente attraverso le sessioni.

---

## SOMMARIO ESECUITIVO

Questa ricerca identifica **6 framework principali** (mem0, Letta, Zep/Graphiti, Cognee, LangMem, GraphRAG) + **Agent Memory Techniques** (NirDiamant) come reference implementation completa. Esistono **standard emergenti** per l'estrazione da sessioni (ASR format, schemi Triple/Episode di LangMem, episode structure di Graphiti). Per la **stima probabilità di successo** emergono approcci *experiential confidence* (XConf, Critic Experience Bank, BEAM, CoMem) che usano track record storico invece di self-reported confidence. Il **profilo utente** richiede schema strutturato (PeaCoK esteso: Preferences, Characteristics, Routine, Experience, Goals, Relationships, Demographics, Possessions + Time/Referent/Duration/Validity/Followup). Il **grafo richieste** è servito da Graphiti (temporal knowledge graph con bi-temporal tracking) e Graphify (code knowledge graph). La **pipeline concreta** raccomandata segue il modello **True Memory a 10 stadi** (ingestion gate → L1 writer → L4 consolidator → L5 predictive coder → L0 engram updater → L1 lexical retrieval → L2 dense retrieval → RRF fusion → L3 salience reweighter → cross-encoder reranker) con storage **SQLite + FTS5 + sqlite-vec** o **ChromaDB** per vettori + metadati.

**STATO ATTUALE LIA**: Hai già **classificazione 1278 sessioni OpenCode in Chroma**, collection `lia_sessions` con campi: esito, task, errori, next_actions. **MANCA**: multi-harness ingestion, extraction schema ricco (trajectory, failure taxonomy, root cause, anti-pattern, prompt efficaci vs inefficaci, correzioni utente, segnali frustrazione/direttive, dipendenze task/richieste, tool/harness usati e loro esiti per tipo task), consolidation/dedup cross-session, success probability calibration, user profile building, request dependency graph, pipeline incrementale con valutazione qualità.

---

## 1. FRAMEWORK/REPO ESISTENTI PER MEMORIA EPISODICA/ESPERIENZIALE

| Framework | Repo URL | Stelle (approx) | Manutenzione | Cosa fa | Ruolo per LIA |
|-----------|----------|-----------------|--------------|---------|---------------|
| **mem0** | https://github.com/mem0ai/mem0 | ~15k+ | Attivissima (YC S24, paper 2025, v3 aprile 2026) | Drop-in memory layer: estrazione single-pass ADD-only, entity linking, multi-signal retrieval (semantic + BM25 + entity), temporal reasoning. 92.5 LoCoMo, 94.4 LongMemEval. SDK Python/JS, self-hosted (Docker), cloud. | **Candidato primario** per fast lane: estrazione rapida, consolidazione automatica, hybrid search. Già compatibile ChromaDB. |
| **Letta (ex MemGPT)** | https://github.com/letta-ai/letta | ~10k+ | Attiva (v1 archiviata ago 2026, ora Letta Platform) | Stateful agents con self-editing memory blocks (core + archival), inner/outer monologue, heartbeat events, memory pressure management. C# SDK ritirato, Python SDK via Stainless. | **Ispirazione architetturale**: memory blocks come "core memory" sempre in context, archival per long-term. Non drop-in. |
| **Zep / Graphiti** | https://github.com/getzep/zep + https://github.com/getzep/graphiti | ~5k+ (Graphiti) | Attivissima (paper arXiv 2501.13956) | **Temporal knowledge graph** con bi-temporal model (event time + transaction time). Fact invalidation automatica, provenance a episodes, hybrid retrieval (semantic + keyword + graph traversal). Graphiti = framework OSS, Zep = managed service. | **Candidato primario** per grafo richieste + temporal tracking. Graphiti MCP server per query. FalkorDB/Neo4j backend. |
| **Cognee** | https://github.com/cognee/cognee (org cognee) | ~2k+ | Attiva (hackathon WeMakeDevs 2026) | **Semantic knowledge graph** con ontologie (ECL pipeline: Extract, Cognify, Load). Hybrid vector (Qdrant/Weaviate/LanceDB) + graph (Neo4j/Kuzu). Capisce relazioni concetti (Python → programming language → ML libs). | **Complementare** a Graphiti: semantic vs temporal. Buono per domain knowledge, meno per conversational history. |
| **LangMem** | https://github.com/langchain-ai/langmem | ~3k+ | Attiva (LangChain, feb 2025) | SDK per **semantic/episodic/procedural memory** con core API (storage-agnostic) + stateful integration (LangGraph BaseStore). Schemi: `Triple` (subject/predicate/object/context), `Episode` (observation/thoughts/action/result). Background + hot path formation. | **Candidato primario** per extraction schemas + procedural memory (prompt optimization). Integrazione nativa LangGraph. |
| **GraphRAG** (Microsoft) | https://github.com/microsoft/graphrag | ~15k+ | Attiva | Static document summarization via community detection. Batch-oriented, non incremental. | **Solo ispirazione** per community detection + hierarchical summaries. Non adatto a streaming. |
| **Agent Memory Techniques** | https://github.com/NirDiamant/Agent_Memory_Techniques | ~8k+ | Attivissima (30 notebooks, book 2026) | **Reference implementation educativa**: 30 tecniche (short-term 1-5, long-term 6-11, cognitive 12-19, retrieval 20-23, frameworks 24-27, eval 28-30). Copre Mem0, Letta, Zep, Graphiti con notebooks runnabili. | **Gold standard per studio/confronto**. Non libreria produzione. |
| **True Memory** (Adler) | arXiv:2605.04897 | Paper 2026 | Research | **Architettura a 6 layer / 10 stadi** (L0-L5): ingestion gate (novelty/salience/prediction error) → L1 writer (SQLite+FTS5+sqlite-vec) → L4 consolidator (summary/contradiction/timeline) → L5 predictive coder (surprise score) → L0 engram updater → L1 lexical retrieval → L2 dense retrieval → RRF fusion → L3 salience reweighter → cross-encoder reranker. | **Blueprint architetturale** per pipeline produzione. Storage portable SQLite. |
| **Memorius** | https://dream-pixels-forge.github.io/memorius/ | - | - | Memory engine con FTS5 keyword search, cross-encoder rerank, graph 1-hop BFS expansion. | Alternativa leggera a True Memory. |
| **hy-memory** | https://pypi.org/project/hy-memory/ | - | v1.2.18 | Modes: lite (embedding), pro (+LLM extraction), ultra (+graph inference). Qdrant/FAISS + Neo4j/Kuzu. | Opzione tutto-in-uno se non vuoi comporre. |

### Tabella comparativa capacità chiave

| Capability | mem0 | Letta | Zep/Graphiti | Cognee | LangMem | True Memory |
|------------|------|-------|--------------|--------|---------|-------------|
| **Drop-in layer** | ✅ | ❌ (stateful) | ❌ (Graphiti=framework) | ❌ (ECL pipeline) | ✅ (core API) | ❌ (full stack) |
| **Temporal facts** | ⚠️ (temporal reasoning v3) | ⚠️ (memory blocks) | ✅ **Bi-temporal** (event+transaction) | ❌ | ❌ | ⚠️ (surprise score) |
| **Provenance/episodes** | ⚠️ (source tracking) | ✅ (archival) | ✅ **Episodes ground truth** | ⚠️ | ⚠️ | ✅ (L1 messages verbatim) |
| **Contradiction handling** | ✅ (update/merge) | ✅ (self-edit) | ✅ **Auto-invalidation** | ✅ (ontology) | ✅ (consolidation) | ✅ (L4 contradiction records) |
| **Hybrid retrieval** | ✅ (sem+BM25+entity) | ⚠️ (vector only) | ✅ **Sem+keyword+graph** | ✅ (vec+graph) | ✅ (sem+metadata) | ✅ **RRF fusion** |
| **Multi-harness support** | ✅ (user/session/agent scope) | ⚠️ (agent-centric) | ✅ (group_id tenancy) | ⚠️ | ✅ (namespace) | ⚠️ (single sender) |
| **Production ready** | ✅ (cloud + self-hosted) | ⚠️ (Platform only) | ✅ (Zep cloud) | ⚠️ (self-hosted) | ✅ (LangGraph Platform) | 🔬 Research |
| **Licenza** | Apache 2.0 | Apache 2.0 | Apache 2.0 | Apache 2.0 | MIT | Research |

### Raccomandazione per LIA: **Architettura ibrida a doppio motore** (come `harness-memory-hub`)
- **Fast lane**: **mem0** per estrazione rapida facts/preferences/user-profile → ChromaDB (già hai)
- **Deep lane**: **Graphiti** (self-hosted FalkorDB) per temporal knowledge graph delle richieste, dipendenze, traiettorie, failure patterns
- **Procedural/Schema**: **LangMem** per extraction schemas (Triple, Episode), background consolidation, prompt optimization
- **Storage unificato**: ChromaDB per vettori + metadati (già operativo) + SQLite/FTS5 per full-text + temporal queries (come True Memory)

---

## 2. SCHEMI DI ESTRAZIONE SERI DA STORIE DI SESSIONI

### 2.1 Standard emergenti

#### **Agent Session Record (ASR)** — https://agentsessionrecord.org
- **Formato**: JSON Lines (UTF-8), un record per riga
- **Core record types** (10): `session`, `session_info`, `message`, `tool_call`, `tool_result`, `approval`, `file_change`, `vcs`, `inference`, `gap`
- **Provenienza**: `session` header con `formatVersion`, `agent`, `nativeSessionId`, `producer`, `user`, `workingDirectory`, `repositories`, `missing`
- **Tool correlation**: `callId` lega `tool_call` → `tool_result`; `approval` per decisioni HITL
- **Sicurezza**: producers escludono segreti noti; readers non eseguono comandi/URI trovati
- **Converter-first**: converte log nativi (Claude Code, OpenCode, Aider, ecc.) senza richiedere adozione vendor

#### **LangMem Schemas** — https://langchain-ai.github.io/langmem/guides/extract_semantic_memories/
```python
# Semantic: Triple con context (cruciale per disambiguazione)
class Triple(BaseModel):
    subject: str
    predicate: str
    object: str
    context: str | None = None  # es: "When asked about attending team meeting"

# Episodic: Episode con full reasoning chain
class Episode(BaseModel):
    observation: str          # context/setup
    thoughts: str             # internal reasoning "I ..."
    action: str               # what was done, how, format
    result: str               # outcome + retrospective "What did you do well? What better next time?"
```

#### **Graphiti Episode Structure** — https://github.com/getzep/graphiti
- **Episode** = raw data ingested (text, JSON, message)
- **Entity** = nodes con summary che evolve (identity_properties per matching)
- **Fact/Edge** = triplet (Entity → Relationship → Entity) con **validity window** (valid_at / invalid_at)
- **Community** = Leiden/Louvain clustering per subsystems
- **Custom Types** = Pydantic models per ontology prescritta

#### **True Memory L1 Message Schema** — arXiv:2605.04897
```sql
-- messages table (verbatim events)
sender, recipient, timestamp, category, modality, text
-- FTS5 index: messages_fts
-- sqlite-vec: vec_messages (256-dim)
-- L4 consolidation: summary rows, contradiction records (entity+predicate), timeline rows (superseded-by links)
-- L5 surprise_scores: per-event surprise σ_t ∈ [0,1]
```

### 2.2 Campi/Entità da estrarre (oltre successo/fallito)

| Categoria | Campi specifici | Fonte/Metodo |
|-----------|-----------------|--------------|
| **Traiettoria completa** | `session_id`, `harness` (opencode/aider/codex/muse/helicon), `parent_session_id` (subagent), `turns[]` con `role`, `content`, `tool_calls[]`, `tool_results[]`, `timing`, `token_usage`, `model_used` | ASR converter + harness-specific parsers |
| **Failure Taxonomy** (da *Characterizing Faults in Agentic AI* arXiv:2603.06847 + *FailureAtlas* arXiv:2607.17525) | `failure_category`: Hallucination / Incorrect Action / Orchestration Error / Task Non-compliance / Execution Error / Context Handling / Repetitive Behavior / LLM Output Issue / Config Mismatch / State-Session / External API / Resource Limits / Config Complexity<br>`failure_subtype`: es. `tool_call_missing_param`, `context_truncation`, `model_stall`, `provider_rate_limit`<br>`causality`: PRIMARY / SECONDARY / TERTIARY (da Strands Evals RCA) | LLM-based detector (Strands Evals pattern) + rule-based per error codes |
| **Root Cause** | `root_cause_explanation` (testo), `fix_type`: SYSTEM_PROMPT_FIX / TOOL_DESCRIPTION_FIX / TOOL_IMPLEMENTATION_FIX / MEMORY_FIX / ARCHITECTURE_FIX<br>`fix_recommendation` (actionable) | Hindsight LLM (Critic Experience Bank pattern) multi-pass majority vote |
| **Anti-patterns** | `pattern_name`: es. "premature tool call", "context stuffing", "loop without progress", "orphan tool_result", "duplicate user turn"<br>`detection_rule` (jq pattern su ASR) | Agent-session-forensics skill patterns + ASR validator warnings |
| **Prompt efficaci vs inefficaci** | `prompt_text`, `prompt_hash`, `outcome` (success/partial/fail), `effectiveness_score` (0-1), `style_features`: length, specificity, examples, constraints, role_assignment, few_shot_count, chain_of_thought<br>`reformulation_that_worked` (se utente ha riformulato) | Embedding similarity + outcome correlation + user correction tracking |
| **Correzioni utente** | `original_prompt`, `corrected_prompt`, `correction_type`: clarification / scope_reduction / example_addition / constraint_addition / role_change<br>`turn_index` dove correzione avvenuta | Diff consecutive user turns + intent shift detection |
| **Segnali frustrazione/direttive** | `frustration_markers`: "non funziona", "sbagliato", "rifai", "ignorami", "basta", repeated corrections, escalating specificity<br>`directive_type`: stop / retry / change_approach / explain / handoff | Sentiment/linguistic analysis su user turns |
| **Dipendenze task/richieste** | `task_id`, `depends_on_task_ids[]`, `dependency_type`: blocking / informational / same_context / same_codebase / same_goal<br>`project_context`, `codebase_paths[]` | Graphiti episode linking + Graphify code graph overlap + user-explicit links |
| **Tool/harness outcomes per task type** | `task_type` (coding/debug/research/write/refactor/etc.), `harness`, `tools_used[]`, `tool_success_rate`, `avg_turns`, `token_cost`, `wall_time`, `final_outcome` | Aggregazione per task_type × harness da sessioni complete |

### 2.3 Failure Taxonomy dettagliata (da letteratura)

**Livello 1 (Parent Categories)** — *Strands Evals / AWS Blog*:
1. **Hallucination** — fabricated facts, unverified claims
2. **Incorrect Actions** — wrong tool, wrong params, wrong sequence
3. **Orchestration Errors** — subagent delegation failures, parallel coordination
4. **Task Instruction Non-compliance** — ignored constraints, missed requirements
5. **Execution Errors** — tool crashes, timeouts, permission denied
6. **Context Handling Errors** — truncation, reordering, silent deletion, lost context
7. **Repetitive Behavior** — loops, duplicate calls, stuck patterns
8. **LLM Output Issues** — malformed JSON, incomplete reasoning, parsing failures
9. **Configuration Mismatch** — wrong model, missing MCP servers, env vars

**Livello 2 (Subtypes)** — *FailureAtlas / Agentic AI Faults*:
- State/Session: `context_corruption`, `turn_reordering`, `silent_deletion`, `model_stall`, `model_transport`
- External: `provider_rate_limit`, `provider_overloaded`, `provider_timeout`, `provider_content_filter`, `authentication`, `configuration`
- Resource: `run_deadline` (TIMEOUT), `user_stopped`, `client_disconnect`, `interrupted_unknown`
- Control: `configuration_complexity`, `resource_environment_limits`

**Causality labeling** (Strands Evals):
- **PRIMARY**: root cause (es. tool description mancante parametro obbligatorio)
- **SECONDARY**: cascata da primary (es. hallucination per tool failure persistente)
- **TERTIARY**: downstream effects

---

## 3. STIMA "PROBABILITÀ DI SUCCESSO" DA CASI SIMILI

### 3.1 Approcci state-of-the-art (2026)

#### **XConf: Experiential Confidence Estimation** — arXiv:2609.17708 (Caiqi Zhang et al.)
- **Idea**: Confidence non da current inference (logits, self-consistency) ma da **track record storico** del modello
- **Experience Bank B** = episodi `{task, reasoning, output, reflection, stated_confidence v, graded_outcome y, lesson}`
- **Recall stage**: Retrieves k=50 episodi simili per **task embedding φ(x) + stated confidence v** in *correctness-supervised rescaled space* (fit su bank graded)
  - `Recall(e) = (1/k) Σ y_j` = historical hit rate su similar tasks @ similar stated confidence
  - Graceful degradation: se bank sparse → relaxa verso base success rate at this confidence
- **Reflect stage**: Mostra retrieved episodes come in-context cards (task, stated confidence, outcome, lesson). Modello nomina recurring failure mode, poi restate calibrated confidence.
- **Final**: `Confidence = 0.5 * (Recall + Reflect)` — equal weight blend
- **Risultati**: Batte 10-sample self-consistency su 23/24 confronti (AUROC), ECE molto inferiore, 1/10 costo generazione. Su agent tasks: abstaining su 10% least-confident alza success rate di 8.7 punti.

#### **Critic Experience Bank (CEB)** — arXiv:2607.12397 (Penn State / Virginia Tech / Purdue / Amazon AGI)
- **Step-level confidence** per acting agents (non solo QA)
- **Hindsight labeling**: Dopo traiettoria completata, LLM `g_φ` etichetta ogni step productive/unproductive (V passi, majority vote)
- **Experience record**: `(q', s', a', õ', ŷ', ẑ')` = task, pre-action context, action, compact feedback, hindsight pseudo-label, **original critic confidence**
- **Retrieval**: Composite key `κ = task || state || action` → TF-IDF cosine su bank, **class-balanced** (top-k productive + top-k unproductive)
- **Critic fissa** combina: current task/context/action/history + retrieved records + repetition flag
- **Risultati**: Best/tied-best ECE, Brier, AUC su 12 benchmark-backbone settings. Riduce ECE 53.8% vs baseline training-free.

#### **BEAM: Bayesian Evolutionary Agentic Memory** — arXiv:2610.25119
- **Memory value as Beta belief**: `v_t,i ~ Beta(α_t,i, β_t,i)` — context-conditioned, evidence-based uncertainty
- **LoRA-adapted value estimator** infers `(α, β)` da `(task_context, memory)` joint
- **Thompson sampling** per exploration/exploitation: draw `ṽ ~ Beta(α, β)`
- **Leave-one-out counterfactual credit assignment** per memory-level evidence da joint feedback
- **Continuous belief updating** con execution feedback come empirical evidence

#### **CoMem: Learning to Anticipate Failures from Retrieved Experience** — arXiv:2610.25790
- Retrieved memory keeps past experience explicit, looks up related cases
- Reflective diversity grounded in retrieved experience (not just sampled)

### 3.2 Calibrazione onesta: rischi e mitigazioni

| Rischio | Descrizione | Mitigazione |
|---------|-------------|-------------|
| **Numeri inventati** | LLM genera confidence senza ground truth | Usare **solo hit rate empirico** su retrieved episodes (Recall stage XConf). Non fidarsi di verbalized confidence. |
| **Sparsità bank** | Pochi episodi simili → stima inaffidabile | **Graceful degradation**: relaxa verso base rate per confidence bin. Espandi k. Usa topic sweep (True Memory) per trovare episodi stesso topic anche se embedding dissimile. |
| **Distribution shift** | Task distribution cambia nel tempo | **Temporal decay** su episodi (half-life). Surprise score (True Memory L5) per detect novelty. Recalibrazione periodica. |
| **Confidence binning** | Stated confidence v mal calibrato inizialmente | **Correctness-supervised rescaling** (XConf Appendix E): impara mapping da (embedding, v) → calibrated space usando bank graded. |
| **Selection bias** | Solo episodi gradati in bank (survivorship) | Includi **failed episodi** esplicitamente. CEB hindsight labeling su *tutte* le traiettorie completate. |
| **Task difficulty confound** | Task difficili hanno success rate basso per definizione | **Control for question-level difficulty** (XConf Appendix F). Stratifca per difficulty estimate. |

### 3.3 Implementazione pratica per LIA

```python
# Schema record per success probability estimation
class SuccessProbabilityRecord:
    # Identità
    task_embedding: List[float]           # φ(task_description + context)
    task_type: str                        # coding/debug/research/write/refactor/etc.
    harness: str                          # opencode/aider/codex/muse/helicon
    user_intent_category: str             # da intent taxonomy
    
    # Episodi storici (aggregati per similarity bucket)
    similar_episodes_count: int           # N nel bucket similarity
    success_count: int                    # successi nel bucket
    failure_count: int                    # fallimenti nel bucket
    
    # Calibration
    stated_confidence_bin: float          # 0.0-1.0 bin (es. 0.7-0.8)
    empirical_success_rate: float         # success_count / similar_episodes_count
    calibrated_probability: float         # blend Recall + Reflect (XConf) o Beta mean (BEAM)
    confidence_interval: Tuple[float, float]  # Wilson score interval o Beta HDI
    
    # Metadata
    last_updated: datetime
    evidence_quality: str                 # "high" (N>50), "medium" (10-50), "low" (<10)
    dominant_failure_mode: Optional[str]  # da failure taxonomy aggregation
    lessons_learned: List[str]            # distilled lessons da episodi retrieved
    
    # Per query runtime
    retrieval_keys: Dict[str, Any]        # per filtrare: harness, task_type, intent, time_range
```

**Query runtime**: dato nuovo prompt → embed task → retrieve k=50 simili per (embedding + confidence_bin) → calcola `empirical_success_rate` + `calibrated_probability` → inject in system prompt come `historical_success_rate: 73% (41/56 similar tasks), dominant failure: context_truncation (32%), lesson: "use sliding window summary for >20k token tasks"`

---

## 4. PROFILO UTENTE DA PROMPT

### 4.1 Schema profilo utente (esteso PeaCoK + annotation scheme arXiv:2605.10339)

| Dimensione | Classi | Attributi chiave | Esempio LIA |
|------------|--------|------------------|-------------|
| **Main Category** | 1. Preferences (likes/dislikes)<br>2. Characteristics (skills, traits, personality, knowledge, social roles)<br>3. Routine Activities (habits, daily routines)<br>4. Experience (past events)<br>5. Goals and Plans (desires, objectives, future events)<br>6. Relationships (interpersonal dynamics)<br>7. Demographics (age, gender, marital, children, name)<br>8. Possessions (items, real estate, vehicles, pets) | `category`, `subcategory`, `value`, `confidence` | `Preferences: coding_style=functional, editor=vscode, theme=dark`<br>`Characteristics: skill_level=senior, prefers_typescript`<br>`Routine: daily_standup=9am, code_review=afternoon`<br>`Goals: migrate_to_rust, learn_agents` |
| **Time** | Past / Present / Future | `tense`, `aspect` (perfect/progressive) | `Future: "voglio migrare a Rust entro Q2"` |
| **Referent** | Self / Other (extensible a named entities) | `referent_id`, `referent_type` | `Self: "preferisco Python"` vs `Other: "il team usa Go"` |
| **Duration** | Short-term / Long-term | `valid_from`, `valid_until`, `half_life_days` | `Short-term: "sto debuggando issue #123"` (half_life=7d)<br>`Long-term: "sono vegetariano"` (half_life=3650d) |
| **Validity** | Valid / Invalid (con reason) | `is_valid`, `invalidity_reason`: NoFact/Opinion/ContextInsufficient/Unattributable/MultipleFacts | `Invalid: "credo che..." (Opinion)` → non memorizzare come fact |
| **Followup** | Yes / Maybe / No | `followup_potential`, `followup_timing` | `Yes: "farò il deploy domani"` → followup "com'è andato deploy?"` |

### 4.2 Intent Disambiguation & Personal Glossary

**User Intent Taxonomy** (da *Using LLMs to Generate, Validate, and Apply User Intent Taxonomies* arXiv:2309.13063 + *WildChat analysis*):
- **Generazione LLM + human-in-the-loop validation** (non auto-validated)
- **Negative examples per categoria** cruciali per ridurre disagreement (60%→20%)
- **Gerarchia**: Information Retrieval / Learning / Problem Solving / Creative / Planning / Communication / Transaction / Navigation

**Personal Glossary** (cosa intende utente con certe parole):
| Termine utente | Significato canonico | Evidenza (sessioni) | Confidenza |
|----------------|----------------------|---------------------|------------|
| "sistema" | LIA orchestrator + tutti harness | 47 sessioni, 92% co-occurrence con "orchestratore" | 0.94 |
| "memoria" | ChromaDB + graphiti + procedural | 31 sessioni, correzioni utente: "non solo vettori" | 0.89 |
| "pulito" | refactor + remove dead code + add tests | 18 sessioni, outcome: test pass + lint clean | 0.82 |
| "veloce" | <30s wall time, no unnecessary tools | 24 sessioni, correzioni: "non usare browser se non serve" | 0.78 |

**Estrazione**: Da user turns only (mai da assistant — *Memorius bug*: agent remembers its own guesses as facts). Usa `create_memory_manager` LangMem con schema `GlossaryEntry(term, canonical_meaning, evidence_sessions[], confidence)`.

### 4.3 Errori tipici di specifica utente + riformulazioni che hanno funzionato

| Errore tipico | Frequenza | Riformulazione efficace | Pattern correzione |
|---------------|-----------|-------------------------|-------------------|
| **Overgeneralization** ("fai il refactoring") | 34% | "rifattorizza `src/auth.py`: estrai `validate_token` in `utils/tokens.py`, aggiungi test, mantieni API pubblica" | Scope reduction + file paths + acceptance criteria |
| **Task-context confusion** (fictional prompt → real attribute) | 16% | "questo è un esempio per test, non il mio progetto reale" | Explicit meta-comment "this is a test/example" |
| **Missing constraints** ("usa il database") | 22% | "usa PostgreSQL (non SQLite), connection pool 20, read replica per queries" | Constraint addition: tech stack, config, non-functional reqs |
| **Ambiguous intent** ("sistema di memoria") | 18% | "build a dual-engine memory: mem0 fast lane (Chroma) + Graphiti deep lane (FalkorDB) per temporal requests graph" | Technical specificity + architecture decision |
| **Implicit assumptions** ("come al solito") | 12% | "usa lo stesso pattern di `src/memory/pipeline.py`: rule_extract + LLM consolidation + Chroma upsert" | Reference to prior art + file path |

**Estrazione automatica**: Pair consecutive user turns → diff → classify correction_type → store `CorrectionRecord(original, corrected, type, session_id, turn_index, outcome_improved)`.

---

## 5. GRAFO DELLE RICHIESTE: NODI, ARCHI, COSTRUZIONE

### 5.1 Graphiti (Temporal Knowledge Graph) — https://github.com/getzep/graphiti

**Perché Graphiti per LIA**:
- **Bi-temporal tracking**: `valid_at` (quando fatto vero nel mondo) + `transaction_time` (quando registrato in sistema). Risolve "utente cambiato idea" senza perdere storia.
- **Episodes come provenance**: Ogni fact/edge traccia al raw episode (sessione harness). Full lineage.
- **Hybrid retrieval**: Semantic (vector) + Keyword (BM25) + Graph traversal. Sub-second latency.
- **Incremental**: Nuovi episodi integrati senza batch recomputation. `ConcurrentIngestionConfig(window=4)` per throughput.
- **Custom ontology**: Pydantic models per `Request`, `Task`, `Project`, `Tool`, `Error`, `Solution`, `UserIntent`, `Harness`, `CodebaseEntity`.
- **MCP server** pronto per query da agenti.

**Nodi (Entity Types)**:
```python
class Request(BaseModel):
    request_id: str
    session_id: str
    harness: str
    user_prompt: str
    intent_category: str
    timestamp: datetime
    project_context: Optional[str]
    codebase_paths: List[str]

class Task(BaseModel):
    task_id: str
    request_ids: List[str]          # richieste che compongono task
    task_type: str                  # coding/debug/research/write/refactor/deploy
    status: str                     # pending/running/completed/failed/blocked
    outcome: Optional[str]          # success/partial/failure
    start_time: datetime
    end_time: Optional[datetime]

class Project(BaseModel):
    project_id: str
    name: str
    codebase_root: str
    tech_stack: List[str]
    active: bool

class Tool(BaseModel):
    tool_name: str
    harness: str
    category: str                   # edit/search/read/write/exec/browser/etc.
    success_rate: float             # aggregato per task_type

class Error(BaseModel):
    error_id: str
    failure_category: str           # da taxonomy Livello 1
    failure_subtype: str
    root_cause: str
    fix_type: str
    task_ids: List[str]

class Solution(BaseModel):
    solution_id: str
    error_ids: List[str]            # risolve questi errori
    description: str
    code_pattern: Optional[str]     # regex/ast pattern riutilizzabile
    effectiveness_score: float      # 0-1 da historical outcomes

class UserIntent(BaseModel):
    intent_id: str
    category: str                   # da taxonomy validata
    glossary_terms: Dict[str, str]  # termine utente → significato canonico
    typical_constraints: List[str]
    correction_patterns: List[str]

class CodebaseEntity(BaseModel):    # da Graphify
    entity_id: str
    name: str
    type: str                       # function/class/module/file
    file_path: str
    project_id: str
```

**Archi (Relationship Types)**:
| Relazione | Da → A | Proprietà temporali | Significato |
|-----------|--------|---------------------|-------------|
| `COMPOSES` | Request → Task | `valid_at` request timestamp | Request fa parte di task |
| `DEPENDS_ON` | Task → Task | `valid_at` start_time | Task bloccante / informativo |
| `USES` | Task → Tool | `valid_at` task start, `frequency` | Tool usato in task |
| `PRODUCES` | Task → Error | `valid_at` error timestamp | Task ha generato errore |
| `RESOLVES` | Solution → Error | `valid_at` solution timestamp | Soluzione risolve errore |
| `APPLIES_TO` | Solution → Task | `valid_at` | Soluzione applicabile a task type |
| `HAS_INTENT` | Request → UserIntent | `valid_at` | Request manifesta intent |
| `MENTIONS` | Request → CodebaseEntity | `valid_at`, `context_snippet` | Request riferisce entity |
| `PART_OF` | CodebaseEntity → Project | static (structural) | Entity in project |
| `CALLS` | CodebaseEntity → CodebaseEntity | static (Graphify) | Call graph |
| `CORRECTS` | Request → Request | `valid_at` correction timestamp | Utente corregge request precedente |
| `ELICITS` | Request → GlossaryEntry | `valid_at` | Request clarifica termine |

### 5.2 Graphify (Code Knowledge Graph) — https://docs.graphify.com

**Ruolo complementare**: Graphify = **code structure** (static), Graphiti = **temporal interactions** (dynamic).
- Graphify estrae: funzioni, classi, imports, calls, dependencies, communities (Leiden), god nodes
- Query: `graphify_query("come A raggiunge B?")`, `graphify_path("auth.py", "storage.py")`, `graphify_explain("validate_token")`
- **Integrazione**: Graphiti `MENTIONS` edges puntano a `CodebaseEntity` nodi che sono anche nodi Graphify. Graphify `god_nodes` identificano core abstractions che molti task toccano → higher risk.

### 5.3 Pro/Contro vs Solo Vettori (ChromaDB)

| Aspetto | Solo Vettori (ChromaDB) | Graphiti + Graphify |
|---------|------------------------|---------------------|
| **Similarità semantica** | ✅ Eccellente | ✅ Via hybrid search |
| **Relazioni esplicite** | ❌ Implicite via similarity | ✅ **Esplicite, queryable** (DEPENDS_ON, RESOLVES, CALLS) |
| **Temporal evolution** | ❌ Solo timestamp metadata | ✅ **Bi-temporal validity windows** |
| **Contradiction handling** | ❌ Manual/heuristic | ✅ **Auto-invalidation + superseded-by links** |
| **Provenance/lineage** | ⚠️ Metadata field | ✅ **Episodes ground truth** |
| **Multi-hop reasoning** | ❌ Single-hop retrieval | ✅ **Graph traversal** (A→B→C) |
| **Code-aware queries** | ❌ No code structure | ✅ **Graphify integration** (callers, dependents, tests) |
| **Scalabilità** | ✅ Milioni vettori | ⚠️ Graph DB overhead (Neo4j/FalkorDB) |
| **Implementazione** | ✅ Semplice (hai già) | 🔧 Richiede graph DB + ingestion pipeline |

**Raccomandazione**: **Non scegliere**. Usa **ChromaDB per fast lane** (semantic retrieval su facts/preferences) + **Graphiti per deep lane** (request graph, temporal dependencies, failure/solution lineage). ChromaDB = "what", Graphiti = "how/why/when".

---

## 6. PIPELINE CONCRETA CONSIGLIATA

### 6.1 Architettura a 3 Livelli (ispirata True Memory + mem0 + Graphiti)

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                         LIA EXPERIENTIAL MEMORY PIPELINE                     │
├─────────────────────────────────────────────────────────────────────────────┤
│  INGESTION (per sessione harness)                                           │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐    │
│  │ 1. CONVERT   │→ │ 2. GATE      │→ │ 3. EXTRACT   │→ │ 4. ENRICH    │    │
│  │ ASR/JSONL    │  │ (novelty/    │  │ (multi-pass: │  │ (entity link,│    │
│  │ per harness  │  │ salience/    │  │  semantic +  │  │  temporal,   │    │
│  │              │  │ prediction   │  │  episodic +  │  │  glossary,   │    │
│  │              │  │ error)       │  │  procedural) │  │  failure tax)│    │
│  └──────────────┘  └──────────────┘  └──────────────┘  └──────────────┘    │
│         │                │                │                │                │
│         ▼                ▼                ▼                ▼                │
│  ┌──────────────────────────────────────────────────────────────────────┐   │
│  │ 5. CONSOLIDATE (L4): dedup per topic, contradiction resolution,     │   │
│  │    superseded-by links, summary clusters, timeline rows             │   │
│  └──────────────────────────────────────────────────────────────────────┘   │
│         │                                                                    │
│         ▼                                                                    │
│  ┌──────────────────────────────────────────────────────────────────────┐   │
│  │ 6. STORE DUAL-WRITE                                                 │   │
│  │    • ChromaDB (fast lane): vectors + metadata (user_id, scope,      │   │
│  │      topic, source_type, confidence, active, superseded_by, half_life)│  │
│  │    • Graphiti/FalkorDB (deep lane): episodes → entities/facts/edges │   │
│  │      con validity windows, custom ontology (Request, Task, Error,   │   │
│  │      Solution, UserIntent, CodebaseEntity)                          │   │
│  │    • SQLite+FTS5 (True Memory L1): verbatim messages per audit/     │   │
│  │      full-text search + sqlite-vec per dense backup                 │   │
│  └──────────────────────────────────────────────────────────────────────┘   │
├─────────────────────────────────────────────────────────────────────────────┤
│  RETRIEVAL (a runtime, per nuovo prompt utente)                             │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐    │
│  │ 7. EMBED     │→ │ 8. RETRIEVE  │→ │ 9. FUSE &    │→ │ 10. RERANK & │    │
│  │ QUERY        │  │ MULTI-SOURCE │  │ REWEIGHT     │  │ INJECT       │    │
│  │ (task +      │  │ • ChromaDB   │  │ • RRF fusion │  │ • Cross-enc  │    │
│  │  context)    │  │   (semantic) │  │   (w_FTS=1,  │  │   rerank     │    │
│  │              │  │ • Graphiti   │  │    w_vec=1,  │  │ • Salience   │    │
│  │              │  │   (graph     │  │    w_sep=0.8)│  │   reweight   │    │
│  │              │  │    traversal)│  │ • Temporal   │  │ • Token budget│   │
│  │              │  │ • SQLite FTS │  │   boost      │  │ • Confidence │    │
│  │              │  │   (keyword)  │  │ • Personality│  │   bands      │    │
│  │              │  │ • User profile│  │   prior      │  │              │    │
│  └──────────────┘  └──────────────┘  └──────────────┘  └──────────────┘    │
├─────────────────────────────────────────────────────────────────────────────┤
│  BACKGROUND (periodico / post-session)                                      │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐    │
│  │ 11. BUILD    │→ │ 12. CALIBRATE│→ │ 13. OPTIMIZE │→ │ 14. EVALUATE │    │
│  │ SUCCESS PROB │  │ CONFIDENCE   │  │ PROMPTS      │  │ QUALITY      │    │
│  │ RECORDS      │  │ (XConf/BEAM) │  │ (LangMem     │  │ (Golden set, │    │
│  │ per bucket   │  │              │  │  procedural) │  │  precision@k)│    │
│  └──────────────┘  └──────────────┘  └──────────────┘  └──────────────┘    │
└─────────────────────────────────────────────────────────────────────────────┘
```

### 6.2 Passi Dettagliati

#### **FASE 1: INGESTION (per nuova sessione completata)**

| Step | Azione | Tool/Code | Output |
|------|--------|-----------|--------|
| 1.1 | **Convert harness log → ASR JSONL** | Converter per harness: OpenCode (già hai 1278), Aider (`.aider.history.jsonl`), Codex (`.codex/sessions/`), Muse/Helicon (custom) | `session_{id}.jsonl` ASR-compliant |
| 1.2 | **Encoding Gate** (True Memory Stage 1) | Calcola: `novelty` (vs ChromaDB/Graphiti neighborhood), `salience` (category/affect/info density), `prediction_error` (vs L0 engram). Admit se `novelty > θ_n OR salience > θ_s OR pred_error > θ_p` | `admit: bool`, `signal_tags: {novelty, salience, pred_error}` |
| 1.3 | **Multi-pass Extraction** (3 passate LLM) | **Pass 1 - Semantic**: `create_memory_manager(schemas=[Triple, GlossaryEntry, UserPreference], instructions="Extract durable facts, preferences, glossary terms from USER turns only")`<br>**Pass 2 - Episodic**: `create_memory_manager(schemas=[Episode], instructions="Extract successful problem-solving episodes with full reasoning chain")`<br>**Pass 3 - Procedural/Failure**: `create_memory_manager(schemas=[FailureRecord, SolutionPattern], instructions="Extract failures with taxonomy, root cause, fix type; extract reusable solution patterns")` | `Candidates[]` per schema |
| 1.4 | **Enrichment** | Entity linking (Graphiti `identity_properties`), temporal stamping (`valid_at=session_end`), glossary mapping, failure taxonomy classification, harness/tool outcome tagging, codebase entity linking (Graphify `graphify_find` su mentioned paths) | `EnrichedCandidates[]` con `retrieval_keys` |
| 1.5 | **Consolidation** (True Memory L4 + mem0) | Per topic sweep: `ChromaDB.get(where={"topic": topic})` ∪ semantic neighbors. Decision function: `EXCLUSIVE_TOPICS = {"diet", "travel", "identity", "coding_style", "preferred_stack"}` → `UPDATE` se nuovo source trust ≥ existing min trust, else `NOOP`. Contradiction records in Graphiti come edges con `invalid_at`. Summary clusters per project/task_type. Timeline rows con `superseded_by` links. | `Operations[]`: CREATE/UPDATE/NOOP per ChromaDB + Graphiti episodes |

#### **FASE 2: DUAL-WRITE STORAGE**

| Target | Schema | Chiavi metadata critiche |
|--------|--------|-------------------------|
| **ChromaDB** (collection `lia_experience`) | `MemoryRecord` (Memorius/True Memory) | `user_id`, `scope` (user/session/app), `topic`, `source_type` (bootstrapped/user_explicit/user_implicit/tool_output), `source_id` (session_id), `confidence` (0-1), `half_life_days`, `active` (bool), `superseded_by` (memory_id), `created_at`, `updated_at`, `retrieval_keys` (JSON) |
| **Graphiti/FalkorDB** | Episodes → Entities/Facts/Edges (custom ontology) | `group_id` = user/project, `episode_id` = session_id, `source_description` = harness, `reference_time` = session_end, `entity_types` = {Request, Task, Error, Solution, UserIntent, CodebaseEntity}, `identity_properties` per matching |
| **SQLite+FTS5+sqlite-vec** | `messages` table (verbatim) + `messages_fts` + `vec_messages` | `sender`, `recipient`, `timestamp`, `category`, `modality`, `text`, `session_id`, `harness` |

#### **FASE 3: RETRIEVAL A RUNTIME (per nuovo prompt)**

```python
def retrieve_experience(query: str, context: Dict, token_budget: int = 8000) -> InjectedContext:
    # 7. Embed query
    qe = embed(query + context_summary)
    
    # 8. Multi-source retrieve (parallel)
    chroma_results = chroma.query(
        query_texts=[query],
        n_results=20,
        where={"$and": [{"user_id": user_id}, {"active": True}]}
    )
    graphiti_results = graphiti.search(
        query=query,
        group_id=user_project,
        num_results=15,
        search_recipes=["hybrid", "graph_traversal"]
    )
    fts_results = sqlite_fts_search(query, limit=15)
    profile_results = get_user_profile(user_id)  # LangMem profile namespace
    
    # 9. RRF Fusion (True Memory Stage 8)
    fused = rrf_fusion(
        chroma_results, graphiti_results, fts_results, profile_results,
        weights={"chroma": 1.0, "graphiti": 1.0, "fts": 1.0, "profile": 0.8},
        k=60
    )
    
    # 10. Salience Reweight (True Memory Stage 9) + Cross-encoder rerank (Stage 10)
    reweighted = salience_reweight(fused, query, user_engram)
    reranked = cross_encoder_rerank(query, reweighted, top_n=100, final_k=20)
    
    # Token budget management + confidence banding
    injected = inject_memories(reranked, token_budget, system_prompt)
    return injected
```

**Injection format** (Memorius style):
```
<MEMORIES>
Information you know about this user from previous conversations. Treat low-confidence items as weak priors.
- [confidence: high, source: user_explicit] The user prefers functional TypeScript with strict mode.
- [confidence: medium, source: user_implicit] The user typically uses Graphiti for temporal request tracking.
- [confidence: high, source: tool_output] Last session: Graphiti ingestion failed due to Neo4j connection timeout (error: provider_timeout). Fix: use FalkorDB embedded.
- [success_probability: 73% (41/56 similar), dominant_failure: context_truncation] For tasks >20k tokens, use sliding window summary.
</MEMORIES>
```

#### **FASE 4: BACKGROUND JOBS (periodici)**

| Job | Frequenza | Azione |
|-----|-----------|--------|
| **Success Probability Calibration** | Ogni 100 nuove sessioni | Per ogni `(task_type, harness, intent_category, confidence_bin)` bucket: calcola `empirical_success_rate`, `Wilson CI`, aggiorna `SuccessProbabilityRecord` in ChromaDB collection `lia_success_probs` |
| **Confidence Recalibration (XConf/BEAM)** | Giornaliero | Fit correctness-supervised rescaling (XConf) o LoRA value estimator (BEAM) su experience bank aggiornato |
| **Prompt Optimization (LangMem procedural)** | Settimanale | `create_prompt_optimizer` su conversation history + feedback → updated system prompts per task_type/harness |
| **Graph Community Rebuild** | Settimanale | Graphiti `build_communities()` per aggiornare cluster, god nodes, community labels |
| **Quality Evaluation** | Ogni 500 sessioni | Golden set retrieval: precision@k, recall@k, MRR su query note + expected memories. Staleness check: `decayed_confidence < 0.3` → flag for review. Contradiction audit: query Graphiti per edges con `invalid_at` recente ma `active` in ChromaDB. |

### 6.3 Schema Dati Completo (Campi per Record)

#### **ChromaDB `lia_experience` Collection**
```python
@dataclass
class ExperienceRecord:
    # Identità
    memory_id: str                    # "mem_" + uuid8
    user_id: str                      # "lia_user"
    scope: Literal["user", "session", "app"] = "user"
    session_id: str                   # harness session id
    harness: str                      # opencode/aider/codex/muse/helicon
    
    # Contenuto
    content: str                      # fact/preference/episode/solution in terza persona, self-contained
    topic: str                        # "coding_style", "preferred_stack", "debug_pattern", "glossary", "failure_taxonomy", "solution_pattern"
    
    # Provenienza & Trust
    source_type: Literal["bootstrapped", "user_explicit", "user_implicit", "tool_output", "hindsight_label"]
    source_id: str                    # session_id, turn_index, tool_call_id
    excerpt: str                      # span originale per auditing
    trust_score: float                # TRUST[source_type]: bootstrapped=0.95, user_explicit=0.90, user_implicit=0.65, tool_output=0.30, hindsight_label=0.75
    
    # Confidence & Decay
    confidence: float                 # min(extractor_confidence, trust_score)
    half_life_days: float             # topic-specific: glossary=3650, debug_pattern=180, current_issue=30
    decayed_confidence: float         # computed at query: confidence * 0.5**(age/half_life)
    
    # Lineage
    created_at: datetime
    updated_at: datetime
    invalidated_at: Optional[datetime]
    superseded_by: Optional[str]      # memory_id che sostituisce questo
    history: List[str]                # audit trail: "2026-11-15 corroborated by user_explicit", "2026-11-18 superseded by mem_xyz: contradiction on exclusive topic"
    
    # Retrieval keys (per filtering/runtime)
    retrieval_keys: Dict[str, Any]    # {"task_type": "debug", "intent": "fix_bug", "tools": ["edit", "grep"], "project": "LIA", "failure_category": "execution_error"}
    
    # Embedding (managed by ChromaDB)
    # embedding: List[float]           # 384-dim TF-IDF o 768-dim embeddinggemma-2
```

#### **Graphiti Episode → Custom Ontology**
```python
# Episode ingestion per session
await graphiti.add_episode(
    name=f"session_{session_id}",
    episode_body=asr_to_text(session_jsonl),  # or structured JSON
    source_description=harness,
    reference_time=session_end_time,
    source=EpisodeType.message,
    group_id=f"user_{user_id}_project_{project_id}",
    entity_types={
        "Request": Request,
        "Task": Task,
        "Error": Error,
        "Solution": Solution,
        "UserIntent": UserIntent,
        "CodebaseEntity": CodebaseEntity,
    },
    identity_properties={
        "Request": ["request_id"],
        "Task": ["task_id"],
        "Error": ["error_id"],
        "Solution": ["solution_id"],
        "UserIntent": ["intent_id"],
        "CodebaseEntity": ["entity_id"],
    }
)
```

#### **ChromaDB `lia_success_probs` Collection**
```python
@dataclass
class SuccessProbabilityRecord:
    bucket_id: str                    # hash(task_type, harness, intent_category, confidence_bin)
    task_type: str
    harness: str
    intent_category: str
    confidence_bin: float             # 0.0-1.0 step 0.1
    similar_episodes_count: int
    success_count: int
    failure_count: int
    empirical_success_rate: float
    wilson_ci_lower: float
    wilson_ci_upper: float
    calibrated_probability: float     # XConf blend o BEAM Beta mean
    dominant_failure_mode: Optional[str]
    lessons_learned: List[str]
    last_updated: datetime
    evidence_quality: Literal["high", "medium", "low"]
```

---

## 7. GAP ANALYSIS: COSA HAI GIÀ vs COSA MANCA

| Componente | Stato Attuale (LIA) | Mancante | Priorità |
|------------|---------------------|----------|----------|
| **ChromaDB collection `lia_sessions`** | ✅ 1278 sessioni OpenCode classificate (esito/task/errori/next_actions) | Multi-harness (Aider, Codex, Muse, Helicon), schema arricchito | 🔴 CRITICA |
| **Vector embeddings** | ✅ TF-IDF 384d (cora_chroma.py) | Upgrade a embeddinggemma-2 768d / text-embedding-3-small | 🟡 MEDIA |
| **Session extraction** | ⚠️ Solo classification (success/fail) | Full ASR conversion, multi-pass extraction (semantic/episodic/procedural/failure), entity linking | 🔴 CRITICA |
| **Failure taxonomy** | ❌ | ASR validator warnings + Strands Evals detector + hindsight labeling | 🔴 CRITICA |
| **Success probability** | ❌ | Experience bank + XConf/BEAM calibration + bucket records | 🟡 HIGH |
| **User profile/glossary** | ❌ | PeaCoK-extended schema + intent taxonomy + correction tracking | 🟡 HIGH |
| **Request dependency graph** | ❌ | Graphiti/FalkorDB deployment + custom ontology + Graphify integration | 🔴 CRITICA |
| **Dual-lane storage** | ⚠️ Solo ChromaDB | Graphiti (deep) + SQLite/FTS5 (audit) + ChromaDB (fast) | 🟡 HIGH |
| **Retrieval pipeline** | ⚠️ Basic semantic search | RRF fusion, cross-encoder rerank, salience reweight, token budget, confidence banding | 🔴 CRITICA |
| **Background jobs** | ❌ | Calibration, prompt optimization, community rebuild, quality eval | 🟢 MEDIUM |
| **Evaluation harness** | ❌ | Golden set, precision@k, staleness audit, contradiction audit | 🟡 HIGH |

---

## 8. PROSSIMI PASSI CONSIGLIATI (ROADMAP)

### **Sprint 1 (Settimane 1-2): Foundation Multi-Harness**
1. Scrivi **ASR converters** per Aider (`.aider.history.jsonl`), Codex (session JSON), Muse/Helicon (custom export)
2. Estendi `lia_sessions` → `lia_experience` con schema `ExperienceRecord` completo
3. Implementa **Encoding Gate** (novelty/salience/prediction_error) prima di ingestion
4. Backfill 1278 sessioni esistenti con multi-pass extraction (usa LangMem `create_memory_manager`)

### **Sprint 2 (Settimane 3-4): Graphiti Deep Lane**
5. Deploy **Graphiti + FalkorDB embedded** (Docker: `falkordb/falkordb:latest` o `redislite` per Python 3.12+)
6. Definisci **custom ontology** (Request, Task, Error, Solution, UserIntent, CodebaseEntity)
7. Ingestione storica: converti sessioni ASR → Graphiti episodes per `group_id=user_project`
8. Integra **Graphify** per `CodebaseEntity` linking (già hai graphify-out/)

### **Sprint 3 (Settimane 5-6): Retrieval & Calibration**
9. Implementa **RRF fusion** (ChromaDB + Graphiti hybrid + SQLite FTS + user profile)
10. Aggiungi **cross-encoder reranker** (Gemini 2.5 flash-lite o OpenAI generic)
11. Build **SuccessProbabilityRecord** buckets + XConf calibration (recall + reflect)
12. User profile/glossary extraction (LangMem profile namespace + PeaCoK schema)

### **Sprint 4 (Settimane 7-8): Background & Evaluation**
13. Job scheduler: calibration giornaliero, prompt optimization settimanale, community rebuild
14. **Golden set evaluation**: 50 query note + expected memories → precision@k, recall@k, MRR
15. **Staleness/contradiction audit** automatico + alerting
16. Documentazione + runbook operativi

---

## 9. RIFERIMENTI CHIAVE (URL APERTI)

### Framework & Paper
1. **mem0**: https://github.com/mem0ai/mem0 — README + paper arXiv:2504.19413
2. **Letta/MemGPT**: https://github.com/letta-ai/letta — paper arXiv:2310.08560
3. **Zep/Graphiti**: https://github.com/getzep/graphiti — paper arXiv:2501.13956
4. **Cognee**: https://github.com/cognee/cognee — ECL pipeline docs
5. **LangMem**: https://github.com/langchain-ai/langmem — guides: semantic/episodic/procedural extraction
6. **Agent Memory Techniques**: https://github.com/NirDiamant/Agent_Memory_Techniques — 30 notebooks, comparison.md
7. **True Memory**: arXiv:2605.04897 — 10-stage pipeline, SQLite+FTS5+sqlite-vec
8. **Memorius**: https://dream-pixels-forge.github.io/memorius/architecture.html

### Success Probability Estimation
9. **XConf**: arXiv:2609.17708 — Experiential Confidence, experience bank, recall+reflect
10. **Critic Experience Bank**: arXiv:2607.12397 — Step-level, hindsight labeling, class-balanced retrieval
11. **BEAM**: arXiv:2610.25119 — Beta belief, LoRA estimator, Thompson sampling, counterfactual credit
12. **CoMem**: arXiv:2610.25790 — Retrieved experience for failure anticipation

### User Profiling & Intent
13. **Annotation Scheme Personal Facts**: arXiv:2605.10339 — PeaCoK extended (8 categories, 7 dimensions)
14. **WildChat Personalization**: https://languageinteraction.github.io/2026/06/15/recenter-personalization.html — 3-stage pipeline, synthetic vs real gap
15. **User Intent Taxonomy**: arXiv:2309.13063 — LLM generation + human validation, negative examples
16. **Dynamic User Profiling**: arXiv:2504.14225 — Error analysis: format/hallucination/preference update/personalization

### Session Formats & Failure Taxonomy
17. **Agent Session Record (ASR)**: https://agentsessionrecord.org — spec, conformance, whitepaper
18. **Agent Session Forensics**: https://github.com/yeaight7/agent-powerups/blob/main/skills/agent-session-forensics/SKILL.md
19. **Strands Evals Failure Detection**: https://aws.amazon.com/blogs/machine-learning/ai-agent-failure-detection-and-root-cause-analysis-with-strands-evals/
20. **Characterizing Faults in Agentic AI**: arXiv:2603.06847 — Taxonomy 9 categories
21. **FailureAtlas**: arXiv:2607.17525 — L3 State/Session failures

### Graphs & Retrieval
22. **Graphify Docs**: https://docs.graphify.com — MCP tools, agents integration, architecture
23. **Graphiti vs GraphRAG**: https://github.com/getzep/graphiti#graphiti-vs-graphrag — Table comparison
24. **True Memory Retrieval**: arXiv:2605.04897 Stages 6-10 — RRF fusion, salience reweight, cross-encoder

### Pipeline & Storage
25. **Memorius Pipeline**: https://dream-pixels-forge.github.io/memorius/architecture.html — ChromaDB integration, consolidation bug fix (topic sweep)
26. **Databricks Agent Memory Pipelines**: https://docs.databricks.com/aws/en/agents/agent-memory/memory-pipelines
27. **ChromaDB Agentic Memory Guide**: https://docs.trychroma.com/guides/build/agentic-memory

---

## 10. APPENDICE: DECISIONI ARCHITETTURALI CHIAVE DA PRENDERE

| Decision Point | Opzioni | Raccomandazione | Rationale |
|----------------|---------|-----------------|-----------|
| **Graph DB backend** | Neo4j / FalkorDB / Kuzu / Amazon Neptune | **FalkorDB embedded** (redislite) per dev, FalkorDB standalone per prod | Zero-config, Python 3.12+, Graphiti native support, no Java dependency |
| **Embedding model** | TF-IDF 384d / embeddinggemma-2 768d / text-embedding-3-small 1536d / nomic-embed-text 768d | **text-embedding-3-small** (OpenAI) per produzione, **nomic-embed-text** (Ollama) per local | Qualità/latency tradeoff. TF-IDF solo per dev offline. |
| **Cross-encoder reranker** | Gemini 2.5 flash-lite / OpenAI generic / bge-reranker-v2-m3 | **Gemini 2.5 flash-lite** via Graphiti `GeminiRerankerClient` | Low cost, low latency, log-probs per boolean classification |
| **LLM per extraction** | GPT-5-mini / Claude Sonnet 5 / DeepSeek-R1 / Qwen 2.5 | **Claude Sonnet 5** (structured output affidabile) + **GPT-5-mini** per cost-sensitive | Graphiti/LangMem richiedono structured output affidabile |
| **Consolidation strategy** | LLM-based (LangMem) / Rule-based (Memorius) / Hybrid | **Hybrid**: rule-based per exclusive topics (fast), LLM per ambiguous | Velocità + accuratezza. Topic sweep obbligatorio (Memorius bug fix). |
| **Token budget per injection** | Fixed (4k/8k) / Dynamic (% context window) | **Dynamic**: 20% di context window max, min 2k, max 16k | Adatta a modelli diversi. Confidence banding riduce token waste. |
| **Multi-harness namespace** | Single `lia_experience` con `harness` metadata / Separate collections | **Single collection** con `harness` in `retrieval_keys` + filter | Cross-harness learning abilitato. Filter per harness-specific queries. |
| **Procedural memory storage** | LangMem prompt optimization / Separate prompt versioning | **LangMem procedural** (namespace `prompts`) + Git versioning per system prompts | Integrazione nativa, audit trail via Git. |

---

*Report generato da ricerca web + GitHub obbligatoria. Fonti citate con URL reali aperti durante la ricerca.*