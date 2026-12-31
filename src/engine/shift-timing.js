// How long a scene change takes and how many crew it needs: a rough estimate from each piece's
// size, never a measured time. Strikes come first, then moves and sets, each job shared among the
// crew. The rules below are guesses a stage manager would adjust; the screen says so. No DOM.

const WALL_OR_PLATFORM = /flat|door|window|arch$|^platform$/;
// Heavy for their size: always two people.
const HEAVY = new Set(['platform', 'piano', 'cabinet', 'bed', 'bookcase', 'counter', 'fireplace']);
// [largest footprint side up to, inches; crew; seconds to strike or set]
const BY_SIZE = [
  [48, 1, 10],
  [96, 2, 30],
  [144, 3, 45],
  [Infinity, 4, 60],
];
const BRACING_SECONDS = 15; // walls and platforms are braced or locked down
const SHARE_OF_SET = { Strike: 1, Set: 1, Move: 0.75, Turn: 0.5 };

// One move as a job: { crew, seconds }, estimated from the piece's type and footprint.
export function job(move) {
  const [, crew, seconds] = BY_SIZE.find(([upTo]) => Math.max(move.w, move.d) <= upTo);
  const people =
    HEAVY.has(move.type) || WALL_OR_PLATFORM.test(move.type) ? Math.max(2, crew) : crew;
  const base = seconds + (WALL_OR_PLATFORM.test(move.type) ? BRACING_SECONDS : 0);
  return { crew: people, seconds: base * SHARE_OF_SET[move.do] };
}

// The time for jobs done side by side by a crew of crewSize, longest first, each job taking the
// people free soonest. A job needing more people than the crew has takes longer, in proportion.
function timeFor(jobs, crewSize) {
  const freeAt = Array(crewSize).fill(0);
  for (const { crew, seconds } of [...jobs].sort((a, b) => b.seconds - a.seconds)) {
    const people = Math.min(crew, crewSize);
    const duration = (seconds * crew) / people;
    freeAt.sort((a, b) => a - b);
    const start = freeAt[people - 1];
    for (let i = 0; i < people; i++) freeAt[i] = start + duration;
  }
  return Math.max(0, ...freeAt);
}

// A scene change (from shiftPlot) with a crew of crewSize: { seconds, crewNeeded, shortHanded }.
export function changeTiming(change, crewSize) {
  const jobs = change.moves.map(move => ({ ...job(move), strike: move.do === 'Strike' }));
  const crewNeeded = Math.max(0, ...jobs.map(j => j.crew));
  const seconds =
    timeFor(
      jobs.filter(j => j.strike),
      crewSize,
    ) +
    timeFor(
      jobs.filter(j => !j.strike),
      crewSize,
    );
  return { seconds, crewNeeded, shortHanded: crewNeeded > crewSize };
}
