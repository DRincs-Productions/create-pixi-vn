# Getting Started

![pixi-vn-cover](https://github.com/user-attachments/assets/9bd54406-f41a-4d2c-959c-96a773a6103c)

<p align="center">
  <a href="https://www.npmjs.com/package/@drincs/pixi-vn" rel="noopener noreferrer nofollow"><img src="https://img.shields.io/npm/v/@drincs/pixi-vn?label=version" alt="npm version"></a>
  <a href="https://www.npmjs.com/package/@drincs/pixi-vn" rel="noopener noreferrer nofollow"><img src="https://img.shields.io/npm/dm/@drincs/pixi-vn" alt="npm downloads per month"></a>
  <a target="_blank" href="https://www.jsdelivr.com/package/npm/@drincs/pixi-vn" rel="noopener noreferrer nofollow"><img alt="jsDelivr hits (npm)" src="https://img.shields.io/jsdelivr/npm/hm/@drincs/pixi-vn?logo=jsdeliver"></a>
  <a href="https://www.npmjs.com/package/@drincs/pixi-vn" rel="noopener noreferrer nofollow"><img alt="NPM License" src="https://img.shields.io/npm/l/@drincs/pixi-vn"></a>
  <a target="_blank" href="https://discord.gg/E95FZWakzp" rel="noopener noreferrer nofollow"><img alt="Discord" src="https://img.shields.io/discord/1263071210011496501?color=7289da&label=discord"></a>
</p>

You can start using Pixi’VN by initializing a new project. To create a new project from a template, run:

```npm
npm create pixi-vn@latest
```

Besides `npm`, the other package managers are supported too (`pnpm`, `yarn` and `bun`):

```bash
pnpm create pixi-vn@latest
yarn create pixi-vn
bun create pixi-vn@latest
```

## Plugins

At the end of the project creation you are asked whether to add optional plugins. You can also add them later to an existing project created from a template, from the project folder:

```npm
npm create pixi-vn@latest add <plugin>...
```

| Plugin | What it is | Command |
| --- | --- | --- |
| Quest system | Adds quests to your game with a quest menu in the UI, built on [NQTR](https://pixi-vn.com/nqtr) (`@drincs/nqtr`). | `npm create pixi-vn@latest add quest-system` |
| Time system | Adds an in-game clock, calendar and [NQTR time configuration](https://pixi-vn.com/nqtr/time) to Visual Novel and Interactive Fiction templates. Point & Click includes its own clock. | `npm create pixi-vn@latest add time-system` |
| Inventory | Adds a player inventory view (with category filters, equippable items and a read-only money display) and example items, initial inventory and shop to Visual Novel, Interactive Fiction and Point & Click templates using `@drincs/pixi-vn-inventory`. | `npm create pixi-vn@latest add inventory` |
| Rigby2D | Lets you show and animate [Rigby2D](https://rigby2d.com/) skeletal animations for characters and objects (`@drincs/pixi-vn-rigby2d`). | `npm create pixi-vn@latest add rigby2d` |
| Spine 2D | Lets you show and animate [Spine 2D](https://esotericsoftware.com/) skeletal animations for characters and objects (`@drincs/pixi-vn-spine`). | `npm create pixi-vn@latest add spine2d` |
| Ink | Adds Ink to an existing React template, with an example knot in `ink/ink-example.ink` that TypeScript can call as `narration.call("ink_example", props)`. | `npm create pixi-vn@latest add ink` |
| Live2D | Lets you show and animate [Live2D](https://www.live2d.com/) models for characters (`@drincs/pixi-vn-live2d`). | `npm create pixi-vn@latest add live2d` |
| Aseprite | Converts `.aseprite`, `.ase` and `.pxo` files into assets usable directly by `AnimatedSprite`, as an [AssetPack](https://pixijs.io/assetpack/) plugin (`aseprite-converter`). | `npm create pixi-vn@latest add aseprite` |

Rigby2D and Spine 2D also install and configure [`skeleton-converter`](https://www.npmjs.com/package/skeleton-converter) as an AssetPack plugin (when the project uses AssetPack), which converts DragonBones and Spriter files into the skeleton JSON and atlas they load. `.ase` and `.aseprite` files are left to the Aseprite plugin.

After adding plugins, you are asked whether to install the AI skills of the packages in your project (the same prompt shown when a project is created), so that plugins such as Rigby2D, Spine 2D or Live2D come with their skills.

React projects also get a `game-project.json` file at the end of the creation, with what you chose: template, game type, narrative language, engine and plugins. shadcn/ui settings are not repeated there, they stay in `components.json`. When the file exists, `add` updates it with the new plugins.

The command first tries the change on a temporary copy of the project: if it cannot be applied without errors, your project is left untouched. While it runs, modified files are backed up as `.back` files, which are removed at the end. It updates `package.json` and the template files but does not install the packages, so run your package manager's `install` afterwards.

## Prerequisites

Before starting, you must have the following tools installed:

- [Node.js](https://nodejs.org/) version 20.19.0 or higher.
- Text editor with TypeScript support or AI coding app, such as:
  - [Visual Studio Code](https://code.visualstudio.com/)
  - [Cursor](https://www.cursor.com/)
  - [ChatGPT](https://chatgpt.com/download/)
  - [Claude](https://claude.com/download)
  - [OpenCode](https://opencode.ai/)
