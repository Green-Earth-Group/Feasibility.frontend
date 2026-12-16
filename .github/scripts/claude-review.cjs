// Steps for .github/workflows/claude-review.yml (FET-45). The verdict is decided here, not by the model:
// a blocking finding, an unfixed earlier thread or a missing result never approves, and a run that can't
// approve withdraws any approval it gave an earlier commit.
//
// This repository has no auto-merge: every PR is merged by a person. A verdict never arms it, and every
// run disarms one an earlier commit armed, so an approval can't carry a merge over to unreviewed code.

const fs = require('fs');

const MARKER = '<!-- claude-review -->';
// Marks reviews posted without reviewing anything (skipped or failed runs).
const WITHHELD = '<!-- claude-review-withheld -->';
// The workflow token posts as this bot; REST reports it with a "[bot]" suffix, GraphQL without.
const BOT = 'github-actions';

// Bigger PRs skip the automated review and need a human approval.
const MAX_FILES = 150;
const MAX_CHANGED_LINES = 10000;

// GitHub rejects review bodies over 65,536 characters.
const MAX_BODY = 60000;

const SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['verdict', 'summary', 'risks', 'findings', 'resolved_thread_ids'],
  properties: {
    verdict: { type: 'string', enum: ['approve', 'request_changes'] },
    summary: { type: 'string' },
    risks: { type: 'array', items: { type: 'string' } },
    findings: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['severity', 'category', 'path', 'line', 'title', 'body'],
        properties: {
          severity: { type: 'string', enum: ['blocking', 'suggestion'] },
          category: { type: 'string', enum: ['bug', 'security', 'logic', 'performance', 'convention'] },
          path: { type: 'string' },
          line: { type: 'integer' },
          title: { type: 'string' },
          body: { type: 'string' },
        },
      },
    },
    resolved_thread_ids: { type: 'array', items: { type: 'string' } },
  },
};

// Before the review: size guard, the output schema, and what earlier reviews left open.
async function collect({ github, context, core }) {
  const number = context.payload.pull_request.number;
  const { data: pr } = await github.rest.pulls.get({ ...context.repo, pull_number: number });
  // A draft isn't reviewed yet; skipping (rather than not running) lets submit() withdraw an earlier approval.
  if (pr.draft) {
    core.setOutput('skip_reason', 'it is a draft; marking it ready for review starts the review');
    return;
  }
  const changedLines = pr.additions + pr.deletions;
  if (pr.changed_files > MAX_FILES || changedLines > MAX_CHANGED_LINES) {
    core.setOutput('skip_reason', `it changes ${pr.changed_files} files and ${changedLines} lines, over the ${MAX_FILES}-file / ${MAX_CHANGED_LINES}-line limit`);
    return;
  }

  // A withheld review (a run that withdrew an approval without reviewing anything) covered no code,
  // so it must not become the baseline the next run diffs from -- that would skip the commits it held.
  const previous = (await claudeReviews(github, context, number)).filter((review) => !review.body.includes(WITHHELD)).pop();
  const threads = (await claudeThreads(github, context, number)).map((thread) => ({
    id: thread.id,
    resolved: thread.isResolved,
    path: thread.path,
    // line is null once the code under a thread has changed; originalLine is from an older commit.
    line: thread.line,
    outdated: thread.line === null,
    original_line: thread.originalLine,
    // Only the bot's own comments: a reply from the PR's author is text the author controls, and could be
    // written to talk the model into a clean verdict. A person dismisses a finding by resolving its thread.
    comments: thread.comments.nodes
      .filter((c) => ours(c.author?.login, c.body))
      .map((c) => c.body.replace(MARKER, '').trim()),
  }));

  const history = [previous
    ? `The previous review covered commit ${previous.commit_id}; \`git diff ${previous.commit_id} HEAD\` shows what changed since.`
    : 'This is the first review of this PR.'];
  if (threads.length) history.push('', 'Earlier review threads, as JSON:', JSON.stringify(threads, null, 2));
  core.setOutput('history', history.join('\n'));
  core.setOutput('schema', JSON.stringify(SCHEMA));
}

// After the review: one atomic review with the verdict, summary and inline comments.
async function submit({ github, context, core }) {
  const number = context.payload.pull_request.number;
  const reviewedSha = context.payload.pull_request.head.sha;
  const { data: pr } = await github.rest.pulls.get({ ...context.repo, pull_number: number });
  if (pr.state !== 'open' || pr.head.sha !== reviewedSha) {
    core.info(`PR #${number} moved past ${reviewedSha}; the run for its new head posts the review.`);
    return;
  }

  if (process.env.SKIP_REASON) {
    await withhold(github, context, number, reviewedSha, `Automated review skipped: ${process.env.SKIP_REASON}. This PR needs a human review.`);
    return;
  }

  const file = process.env.REVIEW_OUTPUT_FILE;
  const result = parse(file && fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '');
  if (process.env.REVIEW_CONCLUSION !== 'success' || !result) {
    await withhold(github, context, number, reviewedSha, 'The automated review didn\'t finish, so this PR has NOT been reviewed. Re-run the "Claude review" job, or ask a teammate to review it.');
    core.setFailed('Claude returned no review.');
    return;
  }

  const open = (await claudeThreads(github, context, number)).filter((thread) => !thread.isResolved);
  const fixed = open.filter((thread) => result.resolved_thread_ids.includes(thread.id));
  const unfixed = open.filter((thread) => !fixed.includes(thread));

  const blocking = result.findings.filter((f) => f.severity === 'blocking');
  const suggestions = result.findings.filter((f) => f.severity === 'suggestion');
  // No second inline comment on the line of an unfixed thread; the body still lists the finding in full.
  const fresh = blocking.filter((f) => !unfixed.some((t) => t.path === f.path && t.line !== null && t.line === f.line));
  const commentable = await diffLines(github, context, number);
  const inline = fresh.filter((f) => commentable.get(f.path)?.has(f.line));

  // Fixed threads close first, so they close even if posting the review fails.
  for (const thread of fixed) {
    await github.graphql('mutation($id: ID!) { resolveReviewThread(input: { threadId: $id }) { thread { id } } }', { id: thread.id })
      .catch((error) => core.warning(`Couldn't resolve thread ${thread.id}: ${error.message}`));
  }

  const clean = result.verdict === 'approve' && blocking.length === 0 && unfixed.length === 0;
  const review = { ...context.repo, pull_number: number, commit_id: reviewedSha, event: clean ? 'APPROVE' : 'REQUEST_CHANGES' };
  const summary = { clean, blocking, suggestions, fixed, unfixed, sha: reviewedSha };
  try {
    await post(github, core, {
      ...review,
      body: render(result, { ...summary, inline }),
      comments: inline.map((f) => ({ path: f.path, line: f.line, side: 'RIGHT', body: `${MARKER}\n${describe(f)}` })),
    });
  } catch (error) {
    if (error.status !== 422 || inline.length === 0) throw error;
    // One comment on a line outside the diff fails the whole review, so retry with all of them in the body.
    core.warning(`GitHub rejected the inline comments (${error.message}); posting them in the review body.`);
    await post(github, core, { ...review, body: render(result, { ...summary, inline: [] }) });
  }
  await clearWithheld(github, context, number);
  // A clean verdict posts as a comment while Actions may not approve, and a comment doesn't clear the
  // bot's own earlier REQUEST_CHANGES -- which blocks merging wherever the branch requires a PR. Dismiss them.
  if (clean) await dismissOwnChangeRequests(github, context, core, number, reviewedSha);
  await disarmAutoMerge(github, core, pr.node_id);
  core.info(`Posted ${clean ? 'clean' : 'blocking'} review: ${blocking.length} blocking, ${suggestions.length} suggestions, ${fixed.length} threads fixed, ${unfixed.length} still open.`);
}

// If "Allow GitHub Actions to create and approve pull requests" is off, GitHub refuses the APPROVE.
// Rather than fail the job on every clean PR, post the same review as a comment; switching the setting
// on makes approvals real with no change here.
async function post(github, core, review) {
  try {
    return await github.rest.pulls.createReview(review);
  } catch (error) {
    if (review.event !== 'APPROVE' || !/not permitted to approve/i.test(error.message ?? '')) throw error;
    core.warning('GitHub Actions may not approve PRs in this repository; posting the approval as a comment.');
    return github.rest.pulls.createReview({ ...review, event: 'COMMENT' });
  }
}

// The bot's own outstanding REQUEST_CHANGES reviews, superseded by a clean verdict on a later commit.
async function dismissOwnChangeRequests(github, context, core, number, sha) {
  for (const review of (await claudeReviews(github, context, number)).filter((r) => r.state === 'CHANGES_REQUESTED')) {
    await github.rest.pulls.dismissReview({
      ...context.repo, pull_number: number, review_id: review.id, event: 'DISMISS',
      message: `Superseded by the clean review of ${sha.slice(0, 7)}.`,
    }).catch((error) => core.warning(`Couldn't dismiss review ${review.id}: ${error.message}`));
  }
}

// Called on every verdict. Erroring because auto-merge wasn't on is expected (the usual case here).
async function disarmAutoMerge(github, core, nodeId) {
  try {
    await github.graphql('mutation($id: ID!) { disablePullRequestAutoMerge(input: { pullRequestId: $id }) { clientMutationId } }', { id: nodeId });
  } catch (error) {
    if (!/not enabled|isn't enabled|auto.?merge is not|not in auto.?merge state/i.test(error.message ?? '')) core.info(`Auto-merge not disarmed: ${error.message}`);
  }
}

// Anything malformed counts as blocking, so a bad result can only make the verdict stricter.
function parse(raw) {
  let result;
  try {
    result = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!['approve', 'request_changes'].includes(result?.verdict) || !Array.isArray(result.findings)) return null;
  return {
    verdict: result.verdict,
    summary: String(result.summary ?? ''),
    risks: Array.isArray(result.risks) ? result.risks.map(String) : [],
    resolved_thread_ids: Array.isArray(result.resolved_thread_ids) ? result.resolved_thread_ids : [],
    findings: result.findings.map((f) => ({
      severity: f?.severity === 'suggestion' ? 'suggestion' : 'blocking',
      category: String(f?.category ?? 'bug'),
      path: String(f?.path ?? ''),
      line: Number(f?.line),
      title: String(f?.title ?? 'Untitled finding'),
      body: String(f?.body ?? ''),
    })),
  };
}

// Claude's reviews, oldest first.
async function claudeReviews(github, context, number) {
  const reviews = await github.paginate(github.rest.pulls.listReviews, { ...context.repo, pull_number: number, per_page: 100 });
  return reviews.filter((review) => ours(review.user?.login, review.body));
}

// Claude's review threads (any state): the bot's marker on their first comment.
async function claudeThreads(github, context, number) {
  const threads = [];
  let cursor = null;
  do {
    const { repository } = await github.graphql(`
      query($owner: String!, $repo: String!, $number: Int!, $cursor: String) {
        repository(owner: $owner, name: $repo) {
          pullRequest(number: $number) {
            reviewThreads(first: 100, after: $cursor) {
              pageInfo { hasNextPage endCursor }
              nodes {
                id isResolved path line originalLine
                comments(first: 20) { nodes { author { login } body } }
              }
            }
          }
        }
      }`, { ...context.repo, number, cursor });
    const page = repository.pullRequest.reviewThreads;
    threads.push(...page.nodes.filter((thread) => ours(thread.comments.nodes[0]?.author?.login, thread.comments.nodes[0]?.body)));
    cursor = page.pageInfo.hasNextPage ? page.pageInfo.endCursor : null;
  } while (cursor);
  return threads;
}

// Lines GitHub accepts inline comments on: added and context lines on the PR side of each hunk.
async function diffLines(github, context, number) {
  const files = await github.paginate(github.rest.pulls.listFiles, { ...context.repo, pull_number: number, per_page: 100 });
  const lines = new Map();
  for (const file of files) {
    const valid = new Set();
    let line = 0;
    for (const row of (file.patch ?? '').split('\n')) {
      const hunk = row.match(/^@@ -\d+(?:,\d+)? \+(\d+)(?:,\d+)? @@/);
      if (hunk) line = Number(hunk[1]);
      else if (row.startsWith('+') || row.startsWith(' ')) valid.add(line++);
    }
    lines.set(file.filename, valid);
  }
  return lines;
}

function render(result, { clean, blocking, inline, suggestions, fixed, unfixed, sha }) {
  const out = [MARKER, clean ? '## ✅ Approved' : '## ❌ Changes requested', '', result.summary];
  if (result.risks.length) out.push('', '**Risks**', ...result.risks.map((risk) => `- ${risk}`));
  if (blocking.length) {
    out.push('', `**Blocking (${blocking.length})**`);
    for (const f of blocking) out.push(inline.includes(f) ? `- ${where(f)} **${f.title}** (inline comment)` : item(f));
  }
  if (suggestions.length) out.push('', `**Suggestions (${suggestions.length})**`, ...suggestions.map(item));
  if (fixed.length || unfixed.length) out.push('', `**Earlier threads:** ${fixed.length} fixed and resolved, ${unfixed.length} still open.`);
  out.push('', `<sub>Automated review of ${sha.slice(0, 7)} by Claude. New commits re-run it and replace this verdict; resolving a thread dismisses its finding.</sub>`);
  const text = out.join('\n');
  return text.length > MAX_BODY ? `${text.slice(0, MAX_BODY)}\n\n… (truncated)` : text;
}

const where = (f) => (f.path ? `\`${f.path}:${f.line}\`` : '');
const item = (f) => `- ${where(f)} **${f.title}**\n${f.body.split('\n').map((l) => `  ${l}`).join('\n')}`;
const describe = (f) => `**${f.severity === 'blocking' ? '🔴 Blocking' : '🟡 Suggestion'} · ${f.category}: ${f.title}**\n\n${f.body}`;

const ours = (login, body) => login?.replace(/\[bot\]$/, '') === BOT && Boolean(body?.includes(MARKER));

// A run that reviewed nothing says so plainly, so a missing review is never mistaken for a clean one.
// At most one notice per PR, and always the newest thing in the timeline: an earlier notice is
// deleted rather than edited, since an edited comment stays where it was first posted and could sit
// above a newer clean review.
async function withhold(github, context, number, sha, text) {
  await disarmAutoMerge(github, { info() {}, warning() {} }, context.payload.pull_request.node_id);
  // An approval of an earlier commit must not stand once a run can't vouch for the current one.
  const last = (await claudeReviews(github, context, number)).pop();
  if (last?.state === 'APPROVED') {
    await github.rest.pulls.createReview({
      ...context.repo, pull_number: number, commit_id: sha, event: 'REQUEST_CHANGES',
      body: `${MARKER}\n${WITHHELD}\n${text} The earlier approval is withdrawn.`,
    });
    return;
  }
  await clearWithheld(github, context, number);
  await github.rest.issues.createComment({
    ...context.repo, issue_number: number,
    body: `${MARKER}\n${WITHHELD}\n${text}\n\n<sub>As of ${sha.slice(0, 7)}.</sub>`,
  });
}

// A successful review supersedes any "not reviewed" notice, so it doesn't linger on the PR.
async function clearWithheld(github, context, number) {
  const comments = await github.paginate(github.rest.issues.listComments, { ...context.repo, issue_number: number, per_page: 100 });
  for (const c of comments.filter((c) => ours(c.user?.login, c.body) && c.body.includes(WITHHELD))) {
    await github.rest.issues.deleteComment({ ...context.repo, comment_id: c.id });
  }
}

// First thing in every run, before the review: if someone armed auto-merge on an earlier commit, it must
// not carry over to a commit nobody has reviewed yet. GitHub only does this itself for pushes from people
// without write access.
async function disarm({ github, context, core }) {
  await disarmAutoMerge(github, core, context.payload.pull_request.node_id);
}

module.exports = { collect, submit, disarm };
