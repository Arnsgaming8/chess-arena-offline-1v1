const friendly={
  great:["Great move! ✅","Nice, that's exactly what I'd play.","Excellent! You found a strong move."],
  ok:["Solid move. {best} was a touch stronger though."],
  inacc:["Small inaccuracy. Take a look at {best}, it keeps more pressure."],
  mist:["Careful! That was a mistake. {best} was much better. Always check what your opponent can capture."],
  hint:["Try looking at {best}.","How about {best}? Think about why it works."]
};
const serious={
  great:["Best or near-best. Clean.","Accurate."],
  ok:["Playable, but {best} was more precise."],
  inacc:["Inaccuracy. {best} was stronger."],
  mist:["That's a mistake. {best} was necessary."],
  hint:["Candidate move: {best}."]
};
const coachL=(base,extra)=>Object.assign({},base,extra);

const BOTS=[
 {id:'rick',name:'Rookie Rick',role:'Trash-talking beginner',av:'😜',elo:400,depth:1,margin:220,blunder:.3,talk:1,L:{
  start:["Hope you brought tissues. 😎","I'm a 400, but my confidence is 3000.","Let's dance!"],
  cap:["Yoink! Thanks for the piece 😂","Nom nom nom.","Was that supposed to be protected?"],
  lost:["Okay okay, lucky shot.","Ouch! That one was on purpose.","Hey, I was saving that piece!"],
  check:["Check! Bet you didn't see that.","Peek-a-boo, your king!"],
  win:["GG EZ 😎 (kidding, good game).","Another one for the highlight reel!"],
  lose:["I demand a rematch. Lag. It was lag.","You got lucky. Really lucky."],
  draw:["A draw? I'll take it. Barely."]}},
 {id:'bella',name:'Coach Bella',role:'Beginner Coach',av:'👩‍🏫',elo:600,depth:1,margin:120,blunder:.2,coach:1,L:coachL(friendly,{
  start:["Hi! I'm Bella. I'll cheer you on and point out mistakes. Hit 💡 if you want a hint."],
  win:["Good effort! Let's review and try again."],lose:["Well played! You're improving fast."],draw:["A draw! Nicely held."]})},
 {id:'ian',name:'Coach Ian',role:'Intermediate Coach',av:'🧑‍🏫',elo:1000,depth:2,margin:80,blunder:.08,coach:1,L:coachL(friendly,{
  start:["Let's work on your tactics. I'll tell you when you slip."],
  win:["Good game. Watch for tactics next time."],lose:["Nicely played, you earned that."],draw:["Draw. Solid game."]})},
 {id:'ada',name:'Coach Ada',role:'Advanced Coach',av:'👩‍💼',elo:1400,depth:2,margin:30,blunder:0,coach:1,L:coachL(serious,{
  start:["Advanced session. Expect precise feedback."],
  win:["Review the critical moments and we'll go again."],lose:["Strong play. Well done."],draw:["Draw. Balanced fight."]})},
 {id:'viktor',name:'Coach Viktor',role:'Tournament Player Coach',av:'🎖️',elo:1800,depth:3,margin:40,blunder:0,coach:1,L:coachL(serious,{
  start:["Tournament conditions. Let's see what you've got."],
  win:["Convert your advantages sooner next time."],lose:["Impressive. You'd do well in a tournament."],draw:["Draw. Respectable."]})},
 {id:'sofia',name:'Coach Sofia',role:'Pro Coach',av:'👑',elo:2200,depth:3,margin:15,blunder:0,coach:1,L:coachL(serious,{
  start:["Pro level. No free moves."],
  win:["Study the endgame. It decides everything."],lose:["Outstanding. Truly."],draw:["A draw against me is a good result."]})},
 {id:'nova',name:'Pro Bot Nova',role:'Strongest bot, trash talks',av:'🤖',elo:2400,depth:3,margin:5,blunder:0,talk:1,L:{
  start:["Nova online. Try to keep up.","I calculate millions of positions a second. Good luck."],
  cap:["Material gained. Resistance is futile.","Predictable."],
  lost:["A fair trade. Don't get used to it.","Hm. Noted."],
  check:["Check. Your king looks nervous.","Check."],
  win:["Victory, as calculated.","Better luck next time, human."],
  lose:["Impossible... recalibrating.","You win this one. Enjoy it."],
  draw:["A draw. Statistically unlikely. Respect."]}}
];