import { labels, modes } from './controls'

const notes = [
  [
    '把日落留在窗边',
    '我喜欢傍晚的房间。窗框把天空裁成两幅画，一边是还没褪去的橙色，一边是刚刚亮起的城市。每次调这间小屋的颜色，我都会先回到这扇窗前。',
  ],
  [
    '一个角落的配色手记',
    '先给木头留一层蜂蜜色，再让蓝绿色墙面把暖色托起来。最后只给屏幕一点亮青色。颜色少一点，房间里的每盏灯就更有自己的位置。',
  ],
  [
    '从平面走进三维',
    '等距视角让我想起小时候玩的像素游戏。一眼能看到整个房间，也能把注意力停在一盆绿植、一本书，或床边那条不起眼的灯带上。',
  ],
]
export const content = {
  desk: {
    art: 'computer',
    title: '工作台',
    intro: '这里放着小屋里的两个交互实验。',
    body: () =>
      '<details open><summary>等距小屋</summary><p>用 Three.js 把独立模型组合成一个实时房间。转动视角，观察木纹、书脊与窗沿之间的细小阴影。</p></details><details><summary>一间房的三种光线</summary><p>切换时刻，看看屏幕的冷青色和床沿的暖光怎样改变房间。</p><div class="mode-actions">' +
      modes
        .map(
          (m) =>
            '<button data-test-light="' +
            m +
            '" class="' +
            (document.body.dataset.light === m ? 'on' : '') +
            '">' +
            labels[m] +
            '</button>',
        )
        .join('') +
      '</div></details>',
  },
  books: {
    art: 'books',
    title: '灵感书架',
    intro: '收在书架上的几篇小屋手记。',
    body: () =>
      notes
        .map(
          ([t, p], i) =>
            '<details ' +
            (i === 0 ? 'open' : '') +
            '><summary>' +
            t +
            '</summary><p>' +
            p +
            '</p></details>',
        )
        .join(''),
  },
  music: {
    art: 'headphones',
    title: '房间电台',
    intro: '挑一段声音，陪你在小屋里待一会儿。',
    body: () =>
      '<div class="track"><div><strong>窗边晚风</strong><small>微风与缓慢的和弦</small></div><button class="play-track" data-track="breeze">播放</button></div><div class="track"><div><strong>夜雨</strong><small>雨声与低音旋律</small></div><button class="play-track" data-track="rain">播放</button></div>',
  },
  clock: {
    art: '',
    title: '电子闹钟',
    intro: '',
    body: () => '<time class="clock-readout"></time><p class="clock-date"></p>',
  },
  about: {
    art: 'cabin',
    title: '你好，我是木杉。',
    intro:
      '我喜欢代码、细小的物件，还有一天快要结束时的光。把这些喜欢的东西放进同一个房间，就有了这间数字小屋。',
    body: () =>
      '<p>工作台上放作品，书架上收灵感，耳机里留着写代码时的环境音。希望你在这里，也能找到一个喜欢的角落。</p><div class="about-tags"><span>创意编程</span><span>三维设计</span><span>声音收藏</span></div>',
  },
}
