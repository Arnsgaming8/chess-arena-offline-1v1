// Bot settings
// depth: search depth (1-5) | nodes: per-depth search budget | margin: allowed centipawn loss
// blunder: chance of a random move (0 to 1) | talk: chats during play | coach: rates your moves
const friendly = {
  great: ["Great move! ✅", "Nice, that's exactly what I'd play.", "Excellent! You found a strong move.", "Yes! That's the one.", "Sharp eyes!"],
  ok: ["Solid move. {best} was a touch stronger though.", "That works. Also have a look at {best}.", "Not bad at all. {best} was the top choice."],
  inacc: ["Small inaccuracy. {best} keeps more pressure.", "Hmm, {best} would have done more here.", "Almost! Compare your move with {best}."],
  mist: ["Careful! {best} was much better. Check what your opponent can capture.", "Oops. {best} was the move. Look for checks, captures and threats.", "That one hurts. Try to spot why {best} was better."],
  hint: ["Try looking at {best}.", "How about {best}? Think about why it works."]
};
const serious = {
  great: ["Best or near-best. Clean.", "Accurate.", "Precisely.", "No notes."],
  ok: ["Playable, but {best} was more precise.", "Acceptable. {best} was stronger."],
  inacc: ["Inaccuracy. {best} was stronger.", "You're drifting. {best} was required."],
  mist: ["That's a mistake. {best} was necessary.", "Serious error. Calculate {best} next time."],
  hint: ["Candidate move: {best}."]
};
const coach = (base, extra) => ({ ...base, ...extra });

const BOTS = [
  { id: "dev", name: "dev", role: "Trash-talking beginner", av: "😜", elo: 400, depth: 1, nodes: 3500, margin: 220, blunder: .5, talk: 1, L: {
    start: ["Hope you brought tissues. 😎", "I'm a 400, but my confidence is 3000.", "Let's dance!", "I watched one chess video. You're finished."],
    cap: ["Yoink! Thanks for the piece 😂", "Nom nom nom.", "Was that supposed to be protected?", "Finders keepers!"],
    lost: ["Okay okay, lucky shot.", "Ouch! That one was on purpose.", "Hey, I was saving that piece!", "It's called a sacrifice. Look it up."],
    check: ["Check! Bet you didn't see that.", "Peek-a-boo, your king!", "Knock knock, Your Majesty."],
    win: ["GG EZ 😎 (kidding, good game).", "Another one for the highlight reel!", "Screenshot taken. Framing it."],
    lose: ["I demand a rematch. Lag. It was lag.", "You got lucky. Really lucky.", "My cat walked on the keyboard."],
    draw: ["A draw? I'll take it. Barely.", "So we're both geniuses. Fine."] } },
  { id: "jasmin", name: "Coach Jasmin", role: "Beginner · fundamentals", focus: "Build opening habits: claim the center, develop your pieces, and castle safely.", av: "👩‍🏫", elo: 600, depth: 1, nodes: 5000, margin: 135, blunder: .28, coach: 1, L: coach(friendly, {
    start: ["Hi! I'm Jasmin. I'll cheer you on and point out mistakes.", "Ready? Control the centre and get your pieces out early."],
    win: ["Good effort! Let's review and try again.", "Every loss teaches something. Rematch?"],
    lose: ["Well played! You're improving fast.", "You beat me! I'm proud of you."],
    draw: ["A draw! Nicely held."] }) },
  { id: "Vayu", name: "Coach Vayu", role: "Intermediate · tactics", focus: "Spot tactical ideas and ask what your opponent is threatening.", av: "🧑‍🏫", elo: 1000, depth: 2, nodes: 8500, margin: 80, blunder: .2, coach: 1, L: coach(friendly, {
    start: ["Let's work on your tactics. I'll tell you when you slip.", "Today's lesson: before every move, ask what I'm threatening."],
    win: ["Good game. Watch for forks and pins next time."],
    lose: ["Nicely played, you earned that."],
    draw: ["Draw. Solid game."] }) },
  { id: "nova", name: "Coach Nova", role: "Club · planning", focus: "Make a plan, improve your least active piece, and keep your pieces coordinated.", av: "👩‍💼", elo: 1400, depth: 3, nodes: 12000, margin: 35, blunder: .10, coach: 1, L: coach(serious, {
    start: ["Let's build a plan and improve your least active piece.", "I'll help you connect your pieces and find useful squares."],
    win: ["Review the critical moments and we'll go again."],
    lose: ["Strong play. Well done."],
    draw: ["Draw. Balanced fight."] }) },
  { id: "teo", name: "Coach Teo", role: "Advanced · calculation", focus: "Calculate forcing moves carefully and compare candidate moves before committing.", av: "🎖️", elo: 1800, depth: 3, nodes: 18000, margin: 22, blunder: .06, coach: 1, L: coach(serious, {
    start: ["Let's calculate checks, captures, and threats before choosing.", "I'll push you to compare candidate moves."],
    win: ["Convert your advantages sooner next time."],
    lose: ["Impressive. You'd do well in a tournament."],
    draw: ["Draw. Respectable."] }) },
  { id: "Fries", name: "Coach Fries", role: "Expert · endgames", focus: "Find accurate continuations, active king moves, and clean endgame technique.", av: "👑", elo: 2250, depth: 4, nodes: 26000, margin: 10, blunder: .02, coach: 1, L: coach(serious, {
    start: ["Expert session. Look for the most precise continuation.", "We'll focus on active pieces and endgame technique."],
    win: ["Study the endgame. It decides everything."],
    lose: ["Outstanding. Truly."],
    draw: ["A draw against me is a good result."] }) },
  { id: "oz", name: "Coach Oz", role: "Expert · defense", focus: "Practice defending difficult positions and turning pressure into counterplay.", av: "🧙", elo: 2200, depth: 4, nodes: 25000, margin: 12, blunder: .025, coach: 1, L: coach(serious, {
    start: ["Let's stay calm under pressure and look for counterplay.", "Every position has a resource. Let's find it."],
    win: ["Good result. Now study where the position changed."],
    lose: ["Well played. You converted your chances."],
    draw: ["A balanced game. Nice defense."] }) },
  { id: "gir", name: "Coach Gir", role: "Master · positional strategy", focus: "Improve your position patiently and anticipate the plans your opponent wants to use.", av: "🧠", elo: 2756, depth: 5, nodes: 44000, margin: 4, blunder: .002, coach: 1, L: coach(serious, {
    start: ["Let's improve your position one move at a time.", "Look for the plan your opponent wants, then make it harder."],
    win: ["Good game. Review the moments where the plan changed."],
    lose: ["The position rewarded precise planning. Let's review it."],
    draw: ["A balanced game. The small positional details mattered."] }) },
  { id: "coach-magnus", name: "Coach Magnus", role: "Grandmaster · positional strategy", focus: "Practice improving your pieces, converting small advantages, and defending difficult endgames.", av: "♔", elo: 2804, depth: 5, nodes: 52000, margin: 1, blunder: 0, coach: 1, L: coach(serious, {
    start: ["Let's work on patient, precise chess. Improve your worst-placed piece.", "I'll help you look for small advantages and clean conversions."],
    win: ["Good technique. Review how you turned the advantage into a win."],
    lose: ["Let's study the endgame and find the last moment to resist."],
    draw: ["A precise game. We can still look for a way to press."] }) },
  { id: "hikaru", name: "Hikaru", role: "Grandmaster · tactical player", av: "⚡", elo: 2792, depth: 5, nodes: 48000, margin: 2, blunder: .001, L: coach(serious, {
    start: ["Let's calculate forcing moves and look for practical chances.", "Checks, captures, threats. Find the move that makes your opponent solve a problem."],
    win: ["Nice conversion. Check where you created the decisive threat."],
    lose: ["Let's review the critical tactic and find the defensive resource."],
    draw: ["A sharp game. Review the moments where the initiative changed."] }) },
  { id: "magnus", name: "Magnus", role: "Grandmaster · positional player", av: "♔", elo: 2804, depth: 5, nodes: 52000, margin: 1, blunder: 0, L: coach(serious, {
    start: ["Let's improve every piece and make the position easier to play.", "Small advantages matter. Keep improving your worst-placed piece."],
    win: ["Good technique. Review how you turned the advantage into a win."],
    lose: ["Let's study the endgame and find the last moment to resist."],
    draw: ["A precise game. We can still look for a way to press."] }) },
  { id: "Vasu", name: "GM Vasu", role: "Strongest bot, trash talks", av: "🤖", elo: 2800, depth: 4, nodes: 32000, margin: 5, blunder: .0005, talk: 1, L: {
    start: ["Vasu online. Try to keep up.", "I calculate. You hope. Good luck.", "Make your first mistake whenever you're ready."],
    cap: ["Material gained. Resistance is futile.", "Predictable.", "I'll be keeping that."],
    lost: ["A fair trade. Don't get used to it.", "Hm. Noted.", "Enjoy it. It was bait."],
    check: ["Check. Your king looks nervous.", "Check.", "Run."],
    win: ["Victory, as calculated.", "Better luck next time, human."],
    lose: ["Impossible... recalibrating.", "You win this one. Enjoy it."],
    draw: ["A draw. Statistically unlikely. Respect."] } }
];

const advancedBot = (id, name, role, av, elo, depth, nodes, margin, blunder) => ({
  id, name, role, av, elo, depth, nodes, margin, blunder,
  L: {
    start: [`${name} ready. Let's play.`, `I'm set for a ${elo}-rated game.`],
    cap: ["I'll take that piece.", "Thanks for the capture."],
    lost: ["Good find.", "You caught that one."],
    check: ["Check.", "Your king is in check."],
    win: ["Good game. I'll be ready for the rematch."],
    lose: ["Well played. You earned that win."],
    draw: ["A draw. Good game."]
  }
});

BOTS.push(
  advancedBot("milo", "Milo", "Developing player", "♟", 1500, 2, 6500, 145, .30),
  advancedBot("tara", "Tara", "Club player", "♝", 1200, 2, 10000, 62, .12),
  advancedBot("imani", "Imani", "Tactical player", "♘", 1600, 3, 15000, 34, .06),
  advancedBot("arden", "Arden", "Expert", "♜", 2000, 4, 22000, 16, .025),
  advancedBot("hikaru-nakamura", "Hikaru Nakamura", "Grandmaster · tactical player", "♛", 2792, 5, 48000, 2, .001),
  advancedBot("orion", "GM Orion", "Top engine challenge", "🤖♛", 3200, 5, 36000, 2, 0)
);
