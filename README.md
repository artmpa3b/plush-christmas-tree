# Plush Christmas tree

A skill for Claude that puts a furry 3D Christmas tree on a web page. A plush ribbon falls from
above and coils into a tree. You decorate it, eight ornaments light the garland, and if you shake
it everything falls off, even the snow.

![A plush ribbon falls and coils into a Christmas tree, ornaments and a garland appear, then the tree is shaken and everything falls off](media/plush-christmas-tree.gif)

[Watch it in full quality](media/plush-christmas-tree.mp4) (12 seconds, no sound). This is the
template as it ships.

Raw WebGL2 in one JavaScript file: no libraries, no images, no build step.

## What you can do with it

| | |
| --- | --- |
| Click the tree | hang an ornament there |
| Click an ornament | it falls off |
| Hold, then move left and right | shake everything off |
| Drag a fallen ornament onto the tree | hang it back |
| Drag from beside the tree, or a quick drag | turn the tree |
| Move the cursor over the fur | it parts and springs back |
| Enter, arrows, Backspace | the same from the keyboard |

## Install the skill

For Claude Code, clone it into your skills folder:

```bash
git clone https://github.com/artmpa3b/plush-christmas-tree ~/.claude/skills/plush-christmas-tree
```

or into `.claude/skills/plush-christmas-tree` inside one project. In the Claude apps, download
`plush-christmas-tree.skill` from the
[latest release](https://github.com/artmpa3b/plush-christmas-tree/releases/latest) and upload it
where you manage your skills.

Then ask in your own words, for example:

> Make a New Year greeting page for my studio. The tree stands on the right, the headline is "…",
> and the balls are in our brand colours.

## Use the template without Claude

```bash
git clone https://github.com/artmpa3b/plush-christmas-tree
npx serve plush-christmas-tree/assets/template
```

In your own page:

```js
import { createTree } from './tree.js';

createTree(canvas, stage); // stage: an empty box that says where the tree stands
```

Options include a red podium, balls only, and light or dark pages. They are listed in
[SKILL.md](SKILL.md#options).

## What is in the repository

```
SKILL.md                    what Claude reads: the workflow, options, what is easy to break
references/tuning.md        every setting, with recipes for colours, shapes and snow
references/integration.md   React, other frameworks, sounds, keyboard
assets/template/            the tree on a white page
media/                      the recording above
```

## Limits

- It needs WebGL2, which every current browser has. There is no fallback picture.
- Checked in Chrome on a Mac and in phone emulation, not on real phones.
- Sounds are included but off in the template.

## Licence

MIT, see [LICENSE](LICENSE). The white five-ray ornament is the Libr logo: the licence covers the
code, not the logo. Set `signEvery: 0` for balls only, or draw your own mark.
