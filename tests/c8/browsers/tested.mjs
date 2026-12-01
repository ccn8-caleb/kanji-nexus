// Decides whether a CI run needs the browser tests, so they run once per change:
//
// * a push to development (or the branch in C8_TESTED_BRANCH): yes, always;
// * a manual run (workflow_dispatch): yes, always;
// * anything else, such as a push to master: only if the same code (the same git
//   tree) hasn't already passed the `browsers` job of this workflow on development.
//   A release merged before development's run finished, or a commit pushed straight
//   to master, is tested before it deploys.
//
// Writes run=true or run=false to $GITHUB_OUTPUT and a line to the run's summary.
// When GitHub's API can't answer, it says run=true: when in doubt, test.
//
//   node tests/c8/browsers/tested.mjs
//
// Needs GITHUB_TOKEN with `actions: read`, and the variables Actions sets
// (GITHUB_REPOSITORY, GITHUB_SHA, GITHUB_REF, GITHUB_EVENT_NAME, GITHUB_WORKFLOW_REF).

import { appendFileSync } from 'node:fs';

const env = process.env;
const branch = env.C8_TESTED_BRANCH || 'development';
const job = env.C8_TESTED_JOB || 'browsers';
const api = env.GITHUB_API_URL || 'https://api.github.com';

export async function decide({ event, ref, repo, sha, workflowRef, get }) {
  if (event === 'workflow_dispatch') return { run: true, why: 'a manual run always tests' };
  if (ref === `refs/heads/${branch}`) return { run: true, why: `a push to ${branch} always tests` };
  // owner/repo/.github/workflows/ci.yml@refs/heads/master → ci.yml
  const workflow = (workflowRef || '').split('@')[0].split('/').pop();
  if (!repo || !sha || !workflow) return { run: true, why: 'not running in GitHub Actions' };

  const { tree } = await get(`/repos/${repo}/git/commits/${sha}`);
  const { workflow_runs: runs = [] } = await get(
    `/repos/${repo}/actions/workflows/${workflow}/runs?branch=${branch}&event=push&status=success&per_page=30`
  );
  for (const r of runs.filter((r) => r.head_commit?.tree_id === tree.sha)) {
    const { jobs = [] } = await get(`/repos/${repo}/actions/runs/${r.id}/jobs?per_page=100`);
    if (jobs.some((j) => j.name === job && j.conclusion === 'success')) {
      return { run: false, why: `the same code passed on ${branch}: ${r.html_url}` };
    }
  }
  return { run: true, why: `no passing ${branch} run has this code` };
}

async function get(path) {
  const res = await fetch(api + path, {
    headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${env.GITHUB_TOKEN}`, 'User-Agent': 'c8-browsers' },
  });
  if (!res.ok) throw new Error(`GitHub API ${res.status} for ${path}`);
  return res.json();
}

if (import.meta.url === `file://${process.argv[1]}`) {
  let result;
  try {
    result = await decide({
      event: env.GITHUB_EVENT_NAME,
      ref: env.GITHUB_REF,
      repo: env.GITHUB_REPOSITORY,
      sha: env.GITHUB_SHA,
      workflowRef: env.GITHUB_WORKFLOW_REF,
      get,
    });
  } catch (err) {
    result = { run: true, why: `couldn't check (${err.message}), so testing` };
  }
  const line = result.run ? `Browser tests: running (${result.why}).` : `Browser tests: skipped, ${result.why}.`;
  console.log(line);
  if (env.GITHUB_OUTPUT) appendFileSync(env.GITHUB_OUTPUT, `run=${result.run}\n`);
  if (env.GITHUB_STEP_SUMMARY) appendFileSync(env.GITHUB_STEP_SUMMARY, `${line}\n`);
}
