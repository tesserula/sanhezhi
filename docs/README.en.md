<h1 align="center">
  <a href="https://yorkiemakoto.github.io/sanhezhi/"><img src="readme/shanhe-zhi.webp" width="100%" alt="Shanhe Zhi · Three Kingdoms — the terraces of Ye at dusk. Play in your browser."></a>
</h1>

<p align="center">
  <strong>Build a city street by street. Lead an army through the Qinling Mountains.</strong><br>
  Shanhe Zhi (山河志) is a single-player, real-time strategy game set in Three Kingdoms China.
</p>

<p align="center">
  <strong><a href="https://yorkiemakoto.github.io/sanhezhi/">Play now</a></strong> · <a href="#first-steps">First steps</a> · <a href="#run-locally">Run locally</a> · <a href="../README.md">中文</a>
</p>

<p align="center">
  <a href="https://yorkiemakoto.github.io/sanhezhi/#战役/219"><img src="readme/campaign-en.webp" width="32%" alt="Choose a scenario and a ruler"></a>
  <a href="https://yorkiemakoto.github.io/sanhezhi/#演武"><img src="readme/skirmish-en.webp" width="32%" alt="Play the battle of Tianshui without touching your campaign save"></a>
  <a href="https://yorkiemakoto.github.io/sanhezhi/#瞿塘峡"><img src="readme/explore-en.webp" width="32%" alt="Explore Qutang Gorge in 3D"></a>
</p>

**The game interface is in Simplified Chinese.** This guide pairs key commands with their in-game labels. The [skirmish](https://yorkiemakoto.github.io/sanhezhi/#演武) is a good place to try the controls without changing a campaign save.

## Thirteen days to Tianshui

In the spring of 219, Zhang Fei has 13,200 soldiers at Hanzhong. Across the mountains, Zhang He holds Tianshui with 7,100. Send 10,000 men north at a steady pace and the army will take 15,000 rations and thirteen days to reach the city. From the moment it leaves, just 3,200 men stand guard at home.

![Three days into the march from Hanzhong to Tianshui. The green line follows the army’s route across the Qinling Mountains.](readme/hanzhong.jpg)

Other rulers can move their armies while yours is on the road. Follow the column, reinforce Hanzhong from a nearby city, or return to Chengdu to work on the grain supply. When the armies meet, the campaign clock stops while you command the battle.

Keep Zhang Fei close to the front and your infantry will lose less morale under attack. Send him on a flanking charge and the infantry may fall outside his command radius.

## First steps

| Start here | What to do |
| --- | --- |
| [Skirmish · 天水演武](https://yorkiemakoto.github.io/sanhezhi/#演武) | Press `Home` to see both armies and click **开战** to start. Use `1`–`4` to select a unit. Click the ground to move or an enemy flag to attack. Press `Space` to pause and `C` to follow a soldier. |
| [Campaign · 天下战役](https://yorkiemakoto.github.io/sanhezhi/) | A fresh save opens in Chengdu, paused. Press `Space` to start the clock, `M` for the realm map, `G` for the city list and `B` to build. Choose **军务 → 调兵 / 出征** to dispatch troops. |
| [Explore · 山川巡游](https://yorkiemakoto.github.io/sanhezhi/#瞿塘峡) | Drag to pan, right-drag to orbit and scroll to zoom. Press `J` to visit another landmark, `P` to save a clean screenshot or `H` to return to the campaign. |

<p align="center">
  <a href="https://yorkiemakoto.github.io/sanhezhi/#成都/西市/夕照"><img src="readme/chengdu.webp" width="49%" alt="Visit Chengdu’s western market at dusk"></a>
  <a href="https://yorkiemakoto.github.io/sanhezhi/#吴郡/水巷"><img src="readme/wu.webp" width="49%" alt="Visit the canals of Wu"></a>
  <br>
  <sub>Click either view to visit Chengdu’s western market or the canals of Wu.</sub>
</p>

In Chengdu, 300 units of grain are stuck outside the city. Spend 24 gold to connect the cross street to the eastern gate in the northern suburbs. That 144-metre road raises the city's grain surplus from 80 to 380 every ten days.

Nine scenarios span 184–222 CE, with 253 officers and 550 routes connecting 229 cities and passes. Choose any faction and take every stronghold to win. Browse the [illustrated atlas](https://yorkiemakoto.github.io/sanhezhi/docs/城邑图录.html) or read about the [historical reconstruction](历史地理.md) in Chinese.

## Run locally

With Git and Node.js 20 or newer installed, run the following commands.

```sh
git clone --depth 1 https://github.com/yorkiemakoto/sanhezhi.git
cd sanhezhi
npm start
```

Open [127.0.0.1:4173](http://127.0.0.1:4173/) with hardware acceleration enabled. Run `npm test` for the test suite or `npm run build` to create a standalone offline copy named `山河志.html`.

Saves stay in your browser. The hosted game, local server and offline file keep separate progress. Use **菜单 → 手动存档** to keep a manual save before you start a new campaign.

## Contributing and credits

[Report an issue](https://github.com/yorkiemakoto/sanhezhi/issues/new) with the scenario, location, browser and steps to reproduce it. The [contributor guide](../CONTRIBUTING.md) explains how the code is organized and which tests to run.

The repository has no project-wide license yet. See the individual notices for [geographic data and textures](../data/NOTICE.txt), [Three.js](../vendor/THREE-LICENSE.txt) and the [Ma Shan Zheng font](../assets/OFL.txt).
