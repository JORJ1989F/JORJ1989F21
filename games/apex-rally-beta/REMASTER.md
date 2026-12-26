# Apex Rally Beta

Version 0.9. Produced by Jack Orville Rose Jr. Made from Apex Rally 3.0 (`JORJ1989F06/games/apex-rally`), which is not changed.

## What was remade

| Part | Before | Now |
| --- | --- | --- |
| Ground, verge, rock | Flat colours with generated noise | Photographed surfaces, evened out and tinted with each rally's own colours, blended by slope, height and wetness |
| Road | Flat colour, generated grain | Photographed gravel, tarmac, snow, sand and mud with wheel tracks, wet shine, cracks and worn paint |
| Trees and plants | Cones, balls and crossed cards | 13 kinds of tree and 6 of undergrowth from photographed leaves on modelled boughs, and a forest beyond the course |
| Landmarks | None | One at every rally, more than 31 m from the road |
| Roadside | Plain start and finish posts | Timing arches, arrow boards, course tape, feather flags, a service park; invented sponsors |
| People, animals, service cars | Boxes | Rounded figures that stand, wave and graze as before |
| Sky | Flat cloud pattern | Clouds with a lit and a shaded side; a low sun no longer whites out the road |
| Colour | ACES | AgX, a light plan for each rally, one grade |
| Menus | Panel in the style of a car dashboard | A rally road book: cream pages, black rubber mat, hi-vis yellow for the thing you are on |

## What was not changed

`tools/compare.sh` compares every file with the original. These are identical, byte for byte: the driving physics, tyres and damage (`physics.js`, `realism.js`), the cars (`car.js`, `coachwork.js`, `parts.js`, `models/`), rivals and points (`rivals.js`), traffic, the 325 cameras, the sound, the film looks, the GPU terrain code and all 8,811 real-road stages (`data/`). Tree and rock counts, and the size of what a car can hit, are the original numbers too.

## Light plan

| Rally | Light | Sun | Sun / sky colour | Haze | The eye goes to | Landmark |
| --- | --- | --- | --- | --- | --- | --- |
| Finland | Low gold sun over the lakes, long pine shadows across the road | 9.5° up, bearing 248° | #ffc48a / #9db8dc | 0.95 | the pale road between dark woods | The lakeside church |
| Sweden | Arctic sunrise: amber light, blue snow shadows, breath in the air | 6.5° up, bearing 118° | #ffcf9f / #9cbcec | 1.0 | the polished blue ruts | The ice hall |
| Monte Carlo | Late light raking the cliffs, the valley already in blue shade | 17° up, bearing 236° | #ffd2a2 / #8fb0e0 | 1.25 | the white edge lines at the hairpins | The hill village |
| Wales | Soft grey light after rain, cloud lying in the trees | 34° up, bearing 190° | #e4e8ea / #c6d0d6 | 1.5 | the shine of the wet road | The ruined castle |
| Kenya | Hard morning sun through hanging red dust | 24° up, bearing 96° | #ffe0b0 / #a8c4e8 | 1.5 | the red road against straw grass | The baobabs and the balloons |
| Greece | White overhead sun, short hard shadows, bleached stone | 64° up, bearing 176° | #fff6e4 / #9fc2f0 | 0.7 | the car: it is the darkest and brightest thing there | The temple |
| Japan | Morning shafts through cedar mist | 21° up, bearing 128° | #fff0cc / #a9cfc4 | 2.0 | the lit gaps between the trunks | The pagoda and the red gates |
| Chile | Pink evening light on the snow of the Andes, violet valleys | 12° up, bearing 285° | #ffb68e / #a4aede | 0.85 | the lit ridge ahead | The mountain observatory |
| Sardinia | Clear sea light, bounce off pale sand | 47° up, bearing 218° | #fff0d6 / #92c4f4 | 0.75 | the turquoise bay and the pale road | The stone tower |
| Iceland | Midnight sun under broken cloud, magenta on black sand | 5.5° up, bearing 338° | #ffb594 / #8fa2d8 | 1.1 | the rim of light on everything | The black church and the geyser |
| West Virginia | Morning fog filling the hollows, sun just over the ridge | 15° up, bearing 102° | #ffe2b8 / #a6c0dc | 2.2 | the road climbing out of the fog | The coal tipple |
| Ohio | Big fair-weather clouds sliding shadows over the fields | 42° up, bearing 205° | #fff2da / #9cc4f2 | 0.8 | the straight road to the grain silos | The round barn and the silos |
| Rhode Island | Pearly sea haze, soft early sun from the water | 19° up, bearing 88° | #fff0d8 / #b4cde4 | 1.6 | the lighthouse | The lighthouse |
| Vermont | Crisp fall morning, leaves lit from behind | 23° up, bearing 132° | #ffe6bc / #9dbde8 | 1.2 | red and gold maples over the road | The white steeple |
| South Dakota | Afternoon sun on banded badlands, storm cloud far off | 29° up, bearing 238° | #ffe4b6 / #9cbcea | 0.9 | the gravel line to the horizon | The wind farm |
| Wyoming | Thin high-plains air, sharp light, deep blue sky | 27° up, bearing 112° | #fff0d2 / #8cb4ee | 0.6 | the lone tower of rock | The lone tower |
| Hawaii | Trade-wind clouds, steamy green light, red earth | 31° up, bearing 92° | #fff2d6 / #96cbe8 | 1.3 | the red road through the green | The lava vent |
| Delaware | Late afternoon over flat marsh, warm and level | 25° up, bearing 246° | #ffeac4 / #a8c8e8 | 1.1 | the pale road through the reeds | The shore towers |
| Washington, D.C. | Clean spring midday, blossom and white stone | 36° up, bearing 168° | #fff2dc / #a2c6f0 | 1.0 | the white obelisk over the trees | The obelisk and the rotunda |
| Greenland | Low cold sun off the icebergs | 10.5° up, bearing 150° | #ffdcb4 / #98bcee | 0.9 | the painted houses | The painted houses and the iceberg |
| Antarctica | A sun that circles low all day, white-out at the edges | 14° up, bearing 200° | #fff0dc / #a2c2ee | 1.2 | the orange station | The research station |
| New Hampshire | Fresh spring light under the White Mountains | 26° up, bearing 146° | #fff0d0 / #9ac2ea | 1.3 | birch trunks at the roadside | The fire lookout |
| I-64 and I-77, West Virginia | Bright open road, sun over the right shoulder | 40° up, bearing 222° | #fff0d8 / #9ec2f0 | 1.0 | the lanes ahead | The arch over the interstate |
| Charleston, WV | River mist and first sun on the gold dome | 12° up, bearing 84° | #ffd6a4 / #a0b8de | 1.7 | the dome below the hill | The gold dome |
| Clendenin, WV | End of a November day along the Elk River | 13° up, bearing 252° | #ffc890 / #9cb0d8 | 1.3 | the lit windows of the town | The river bridge and the coal train |

"Time and weather" still offers the original's 24 hours and weathers in every rally.

## What must stand out, in order

1. The car: a soft edge of sky light all round it
2. The road: always the lightest or the smoothest thing in the picture
3. The next corner: red and white boards, and the pace notes
4. Anything that can be hit
5. The landmark
6. Everything else, which loses strength with distance

"High visibility" turns the edge light up, makes the readouts solid black and frames the pace notes.

## Menus

The style is a rally road book, because that is the object a co-driver really holds: numbered boxes, printed rules, stamps, cards clipped to a board. Yellow always means "this is the thing you are on", and orange always means "go".

## Graphics levels

| Level | Drawn at up to | Downloads before the first stage |
| --- | --- | --- |
| Quick | 900p (720p on weak graphics) | 2.9 MB |
| Medium | 1080p | 2.9 MB |
| High | 1440p | 8.7 MB |
| 4K Ultra | 3840 x 2160 | 8.7 MB |

Measured with `tools/sizes.py`: every file the page asked for, with text counted as GitHub Pages sends it (gzip).

## Findings

- `games/shared/pop.js` patches a line of three.js's own shader text. This game draws with three.js node materials, which never contain that line, so the script would do nothing here. The edge light and grading are built into the game instead.
- The original's "Medium" used 4x multisampling. Here Medium uses FXAA, which is lighter; "Smooth edges: Fine" still gives multisampling.
- The frame rate could not be measured: this was built on a computer without a graphics card.

## Tools

- `python3 tools/pack.py` after changing any program file: it writes the list the loading bar counts
- `python3 tools/manifest.py` after changing any file: it writes the list for "Play offline"
- `python3 tools/test.py <address>` runs the tests in Chrome
- `python3 tools/drive.py <address> fin swe ...` drives whole stages with the real controls
