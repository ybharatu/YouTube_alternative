#!/usr/bin/env node
// Print the design-relevant numbers from the capture JSONs, compactly.
import fs from 'node:fs';
import path from 'node:path';

const CAP = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const load = (f) => JSON.parse(fs.readFileSync(path.join(CAP, f), 'utf8'));
const S = (v) => (v === null || v === undefined ? '—' : typeof v === 'object' ? JSON.stringify(v) : String(v));

const files = process.argv.slice(2).length
  ? process.argv.slice(2)
  : ['measure-home-1440.json', 'measure-home-390.json', 'measure-channel-1440.json', 'measure-channel-390.json',
     'measure-search-1440.json', 'measure-search-390.json', 'measure-watch-1440.json', 'measure-watch-390.json',
     'measure-shorts-1440.json', 'measure-shorts-390.json', 'measure-subscriptions-1440.json', 'measure-history-1440.json'];

for (const f of files) {
  let d; try { d = load(f); } catch { console.log(`\n### ${f} MISSING`); continue; }
  console.log(`\n${'='.repeat(78)}\n### ${f}  ->  ${d.url}  ${d.viewport.innerWidth}x${d.viewport.innerHeight} mobile-touch=${d.viewport.hasTouch}`);
  console.log(`present: ${JSON.stringify(d.present)}`);
  console.log(`flags: ${JSON.stringify(d.flags)}`);
  console.log(`-- responsive -- ${JSON.stringify(d.responsive)}`);

  console.log(`-- colors.light: htmlBg=${S(d.colors.light.htmlBg)} appBg=${S(d.colors.light.appBg)} mastheadBg=${S(d.colors.light.mastheadBg)} guideBg=${S(d.colors.light.guideBg)} chipBarBg=${S(d.colors.light.chipBarBg)}`);
  console.log(`   LIGHT TOKENS ${JSON.stringify(d.colors.light.tokens)}`);
  console.log(`-- colors.dark:  htmlBg=${S(d.colors.dark.htmlBg)} appBg=${S(d.colors.dark.appBg)} mastheadBg=${S(d.colors.dark.mastheadBg)} guideBg=${S(d.colors.dark.guideBg)} chipBarBg=${S(d.colors.dark.chipBarBg)}`);
  console.log(`   DARK TOKENS  ${JSON.stringify(d.colors.dark.tokens)}`);

  const m = d.masthead;
  console.log(`-- masthead host=${S(m.host && { w: m.host.w, h: m.host.h })} container=${S(m.container && { w: m.container.w, h: m.container.h, pad: m.container.padding })}`);
  console.log(`   start=${S(m.start && { w: m.start.w, h: m.start.h, x: m.start.x })} center=${S(m.center && { w: m.center.w, h: m.center.h, x: m.center.x })} end=${S(m.end && { w: m.end.w, h: m.end.h, x: m.end.x })}`);
  console.log(`   guideBtn=${S(m.guideButton && { w: m.guideButton.w, h: m.guideButton.h, x: m.guideButton.x, r: m.guideButton.radius, bg: m.guideButton.bg })} logoLink=${S(m.logoLink && { w: m.logoLink.w, h: m.logoLink.h, x: m.logoLink.x, pad: m.logoLink.padding })} logoIcon=${S(m.logoIcon && { w: m.logoIcon.w, h: m.logoIcon.h })} country=${S(m.countryCode && { w: m.countryCode.w, h: m.countryCode.h, color: m.countryCode.color, fs: m.countryCode.fontSize })}`);
  console.log(`   searchbox host=${S(m.searchboxHost && { w: m.searchboxHost.w, h: m.searchboxHost.h, x: m.searchboxHost.x, r: m.searchboxHost.radius, pad: m.searchboxHost.padding })}`);
  console.log(`   inputBox=${S(m.searchInputBox && { w: m.searchInputBox.w, h: m.searchInputBox.h, x: m.searchInputBox.x, r: m.searchInputBox.radius, bg: m.searchInputBox.bg, pad: m.searchInputBox.padding })}`);
  console.log(`   searchInput=${S(m.searchInput && { w: m.searchInput.w, h: m.searchInput.h, x: m.searchInput.x, fs: m.searchInput.fontSize, lh: m.searchInput.lineHeight, color: m.searchInput.color, bg: m.searchInput.bg })} attrs=${S(m.searchInputAttrs)}`);
  console.log(`   searchBtn=${S(m.searchButton && { w: m.searchButton.w, h: m.searchButton.h, x: m.searchButton.x, r: m.searchButton.radius, bg: m.searchButton.bg })} aria=${S(m.searchButtonAria)} icon=${S(m.searchButtonIcon && { w: m.searchButtonIcon.w, h: m.searchButtonIcon.h })}`);
  console.log(`   voice=${S(m.voiceButton && { w: m.voiceButton.w, h: m.voiceButton.h, x: m.voiceButton.x, r: m.voiceButton.radius })} create=${S(m.createButton && { w: m.createButton.w, h: m.createButton.h, x: m.createButton.x, r: m.createButton.radius, bg: m.createButton.bg })} notif=${S(m.notificationButton && { w: m.notificationButton.w, h: m.notificationButton.h, x: m.notificationButton.x })} avatar=${S(m.avatarButton && { w: m.avatarButton.w, h: m.avatarButton.h, x: m.avatarButton.x })} signIn=${S(m.signInButton && { w: m.signInButton.w, h: m.signInButton.h, x: m.signInButton.x, r: m.signInButton.radius, bg: m.signInButton.bg, color: m.signInButton.color, fs: m.signInButton.fontSize, fw: m.signInButton.fontWeight, pad: m.signInButton.padding })}`);
  console.log(`   endChildren=${S(m.endChildren)}`);

  const g = d.guide;
  console.log(`-- guide renderer=${S(g.renderer && { w: g.renderer.w, h: g.renderer.h, x: g.renderer.x, y: g.renderer.y })} content=${S(g.content && { w: g.content.w, x: g.content.x, pad: g.content.padding })} sections=${g.sections} entries=${g.entryCount}`);
  console.log(`   entry=${S(g.entry && { w: g.entry.w, h: g.entry.h, x: g.entry.x, y: g.entry.y, r: g.entryRadius, bg: g.entryBg })} paperItem=${S(g.entryPaperItem && { w: g.entryPaperItem.w, h: g.entryPaperItem.h, pad: g.entryPadding })} font=${S(g.entryFont)}`);
  console.log(`   icon=${S(g.entryIcon && { w: g.entryIcon.w, h: g.entryIcon.h, x: g.entryIcon.x })} iconMargin=${S(g.entryIconMargin)} iconColor=${S(g.entryIconColor)}`);
  console.log(`   title=${S(g.entryTitle && { w: g.entryTitle.w, h: g.entryTitle.h, x: g.entryTitle.x })} titleType=${S(g.entryTitleType)}`);
  console.log(`   active=${S(g.activeEntry)}`);
  console.log(`   guideVisible=${g.guideVisible} miniVisible=${g.miniGuideVisible} mini=${S(g.miniGuide && { w: g.miniGuide.w, h: g.miniGuide.h, pad: g.miniGuide.padding })} miniItems=${S(g.miniGuideItems && { w: g.miniGuideItems.w, h: g.miniGuideItems.h, margin: g.miniGuideItems.margin })} miniEntry=${S(g.miniEntry && { w: g.miniEntry.w, h: g.miniEntry.h })} miniEntryIcon=${S(g.miniEntryIcon && { w: g.miniEntryIcon.w, h: g.miniEntryIcon.h })} miniTitleType=${S(g.miniEntryTitleType)}`);
  console.log(`   appAttrs=${S(g.appAttrs)}`);
  console.log(`   firstEntries=${S(g.firstEntries.slice(0, 5))}`);

  const c = d.chips;
  console.log(`-- chips bar=${S(c.bar && { w: c.bar.w, h: c.bar.h, y: c.bar.y, bg: c.bar.bg, pad: c.bar.padding })} wrapper=${S(c.wrapper && { w: c.wrapper.w, h: c.wrapper.h })} scroller=${S(c.scroller && { w: c.scroller.w, h: c.scroller.h })} count=${c.chipCount} scrollable=${c.isScrollable} sw=${c.scrollWidth} cw=${c.clientWidth}`);
  console.log(`   chip=${S(c.chip && { w: c.chip.w, h: c.chip.h, x: c.chip.x, y: c.chip.y })} inner=${S(c.chipInner && { w: c.chipInner.w, h: c.chipInner.h })} innerComputed=${S(c.chipInnerComputed)}`);
  console.log(`   chipItems=${S(c.items.slice(0, 4))}`);

  for (const [k, gr] of Object.entries(d.grid)) {
    if (!gr || gr.present === false) { console.log(`-- grid.${k}: absent`); continue; }
    console.log(`-- grid.${k}: renderer=${S(gr.renderer && { w: gr.renderer.w, h: gr.renderer.h, x: gr.renderer.x, y: gr.renderer.y, pad: gr.renderer.padding })}`);
    console.log(`   contents=${S(gr.contents && { w: gr.contents.w, x: gr.contents.x, margin: gr.contents.margin, pad: gr.contents.padding })}`);
    console.log(`   vars=${S(gr.computed && gr.computed.vars)}`);
    console.log(`   items=${gr.itemCount} rows=${gr.rowCount} perRow=${S(gr.itemsPerRow)} colXs=${S(gr.columnXs)} colW=${S(gr.columnWidths)} gutters=${S(gr.gutters)} rowPitch=${S(gr.rowPitchY)}`);
    console.log(`   item=${S(gr.item && { w: gr.item.w, h: gr.item.h, x: gr.item.x, y: gr.item.y })} margin=${S(gr.itemMargin)} cssWidth=${S(gr.itemComputedWidth)}`);
    console.log(`   thumb=${S(gr.thumbnail && { w: gr.thumbnail.w, h: gr.thumbnail.h, x: gr.thumbnail.x, y: gr.thumbnail.y })} radius=${S(gr.thumbnailRadius)} aspect=${S(gr.thumbnailAspect)} img=${S(gr.thumbnailImg && { w: gr.thumbnailImg.w, h: gr.thumbnailImg.h })}`);
    console.log(`   title=${S(gr.titleBox && { w: gr.titleBox.w, h: gr.titleBox.h, x: gr.titleBox.x, y: gr.titleBox.y })} type=${S(gr.titleType)} gapThumbTitle=${S(gr.gapThumbnailToTitle)}`);
    console.log(`   metaRow=${S(gr.metaRowBox && { w: gr.metaRowBox.w, h: gr.metaRowBox.h, y: gr.metaRowBox.y })} type=${S(gr.metaRowType)} margin=${S(gr.metaRowMargin)}`);
    console.log(`   channelNameType=${S(gr.channelNameType)} avatar=${S(gr.avatarBox && { w: gr.avatarBox.w, h: gr.avatarBox.h })}`);
    console.log(`   duration=${S(gr.durationBox && { w: gr.durationBox.w, h: gr.durationBox.h })} text=${S(gr.durationText)} radius=${S(gr.durationRadius)} pad=${S(gr.durationPadding)}`);
    console.log(`   firstSix=${S(gr.firstSix)}`);
    console.log(`   titles=${S(gr.sampleTitles.slice(0, 4))}`);
  }

  if (d.search && Object.keys(d.search).length) console.log(`-- search: ${S(d.search)}`);
  if (d.watch && Object.keys(d.watch).length) console.log(`-- watch: ${S(d.watch)}\n   typography.watch=${S(d.typography.watch)}`);
  if (d.channel && Object.keys(d.channel).length) console.log(`-- channel: ${S(d.channel)}`);
  if (d.shorts && Object.keys(d.shorts).length) console.log(`-- shorts: ${S(d.shorts)}`);
  if (d.feedGate && Object.keys(d.feedGate).length) console.log(`-- feedGate: ${S(d.feedGate)}`);
  console.log(`-- text: ${d.text.slice(0, 320)}`);
}
