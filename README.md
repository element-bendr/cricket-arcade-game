# Cricket Arcade

A one-minute cricket game for the browser: three overs, three wickets, 60 to win. Each over brings a different bowler, and from 1 December to 6 January Santa's team joins in.

**[Play it](https://element-bendr.github.io/cricket-arcade-game/)** on a phone or a computer.

![Santa bowling to a batter in a snowy, floodlit cricket ground](preview.png)

## How to play

- Press **←** or **→**, or tap that half of the screen, to swing to that side.
- Swing as the ball reaches the bat, on the side it comes to.
- If the ball is far off to one side, leave it: a wide is a free run.

| Your timing | Result |
| --- | --- |
| Within 0.05 s of perfect | Six |
| Within 0.1 s | Four |
| Within 0.14 s | Two runs |
| Within 0.19 s | One run |
| Any worse, or no swing | Bowled |

If you pick the wrong side you're caught, unless your timing is perfect.

Reach 60 and you've won, but keep batting for your best score.

## Challenge a friend

After a match, press **Challenge a friend** to send a link such as "I made 41. Beat it." Your friend faces the same balls from the same bowlers. The only difference is the pace, because a bowler still speeds up after each six they're hit for.

The balls, your score and your name are all in the link, so there's no server or login. That also means someone could edit a link to claim a score they never made.

## The bowlers

Every match draws three at random: one of each kind, in any order. Outside Christmas, only the usual ones play.

| Kind | Christmas | Usual | Style |
| --- | --- | --- | --- |
| Spin | Twinkle the elf | Uncle Twirl | Slow. More than half the balls turn to the other side after the bounce |
| Pace | Blitzen the reindeer | Thunder | Fast and straight, all the time |
| Tricks | Santa | The Fox | Fast, medium and slow balls with no warning, and more wides |

Every six makes that bowler 5% faster, up to 15%.

## How it's made

The 3D ground uses [three.js](https://threejs.org), loaded from a CDN. Every model, texture and sound is made in code, so there are no asset files. Without WebGL 2 the game falls back to a flat ground drawn on a canvas; add `?look=flat` to see it. Add `?effects=on` for switches that turn each graphics effect on and off, and the frame rate.

| File | Job |
| --- | --- |
| `src/rules.js` | The match rules, with no drawing, so they can be tested |
| `src/bowlers.js` | The bowlers' names and what they say |
| `src/challenge.js` | Writes and reads challenge links |
| `src/scene3d.js` | The 3D ground, its effects and the camera |
| `src/pacer.js` | Lowers and restores sharpness to hold the frame rate |
| `src/figures.js` | The players in 3D |
| `src/surfaces.js` | PBR textures made from noise |
| `src/scene.js` | The flat ground, players and ball |
| `src/sound.js` | Bat, crowd, bowler entrances and sleigh bells |
| `src/game.js` | Controls, timing and the scoreboard |

## Run it yourself

You need Python 3 to serve the files and Node.js 20 or newer for the tests.

```bash
npm start   # then open http://localhost:8080
npm test
```

Add `?season=christmas` or `?season=normal` to the address to see either version on any day.

MIT licence.
