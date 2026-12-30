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
  { id: "jasmin", name: "Coach Jasmin", role: "Beginner coach", av: "👩‍🏫", elo: 600, depth: 1, nodes: 5000, margin: 120, blunder: .25, coach: 1, L: coach(friendly, {
    start: ["Hi! I'm Jasmin. I'll cheer you on and point out mistakes.", "Ready? Control the centre and get your pieces out early."],
    win: ["Good effort! Let's review and try again.", "Every loss teaches something. Rematch?"],
    lose: ["Well played! You're improving fast.", "You beat me! I'm proud of you."],
    draw: ["A draw! Nicely held."] }) },
  { id: "Vayu", name: "Coach Vayu", role: "Intermediate coach", av: "🧑‍🏫", elo: 1000, depth: 2, nodes: 8500, margin: 80, blunder: .2, coach: 1, L: coach(friendly, {
    start: ["Let's work on your tactics. I'll tell you when you slip.", "Today's lesson: before every move, ask what I'm threatening."],
    win: ["Good game. Watch for forks and pins next time."],
    lose: ["Nicely played, you earned that."],
    draw: ["Draw. Solid game."] }) },
  { id: "rose", name: "Coach Rose", role: "Advanced coach", av: "👩‍💼", elo: 1400, depth: 3, nodes: 12000, margin: 30, blunder: .15, coach: 1, L: coach(serious, {
    start: ["Advanced session. Expect precise feedback.", "Make a plan, then improve your worst piece."],
    win: ["Review the critical moments and we'll go again."],
    lose: ["Strong play. Well done."],
    draw: ["Draw. Balanced fight."] }) },
  { id: "ajun", name: "Coach Ajun", role: "Tournament player coach", av: "🎖️", elo: 1800, depth: 3, nodes: 18000, margin: 20, blunder: .07, coach: 1, L: coach(serious, {
    start: ["Tournament conditions. Let's see what you've got.", "Watch your clock and your king."],
    win: ["Convert your advantages sooner next time."],
    lose: ["Impressive. You'd do well in a tournament."],
    draw: ["Draw. Respectable."] }) },
  { id: "Fries", name: "Coach Fries", role: "CM", av: "👑", elo: 2200, depth: 4, nodes: 26000, margin: 10, blunder: .02, coach: 1, L: coach(serious, {
    start: ["Pro level. No free moves.", "One loose piece is all I need."],
    win: ["Study the endgame. It decides everything."],
    lose: ["Outstanding. Truly."],
    draw: ["A draw against me is a good result."] }) },
  { id: "Vasu", name: "GM Vasu", role: "Strongest bot, trash talks", av: "🤖", elo: 2500, depth: 4, nodes: 32000, margin: 5, blunder: .0005, talk: 1, L: {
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
  advancedBot("milo", "Milo", "Developing player", "🧩", 800, 2, 6500, 145, .30),
  advancedBot("tara", "Tara", "Club player", "♘", 1200, 2, 10000, 62, .12),
  advancedBot("imani", "Imani", "Tactical player", "♗", 1600, 3, 15000, 34, .06),
  advancedBot("arden", "Arden", "Expert", "♜", 2000, 4, 22000, 16, .025),
  advancedBot("orion", "GM Orion", "Top engine challenge", "🤖", 2800, 5, 36000, 2, 0)
);
