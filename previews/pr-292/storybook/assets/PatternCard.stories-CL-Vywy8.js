import{n as e}from"./rolldown-runtime-sJBDdmOt.js";import{b as t,g as n,t as r,v as i}from"./src-BoDCzajE.js";import{h as a}from"./iframe-CDvNTtT0.js";import{o,r as s}from"./createLucideIcon-CzaSiPRY.js";import{n as c,t as l}from"./withLiveArgs-vDugJ6Fs.js";var u,d,f,p,m,h,g,_,v,y,b,x;function S(){return(S=e((()=>{r(),s(),l(),u=a(),{expect:d,fn:f,userEvent:p,waitFor:m,within:h}=__STORYBOOK_MODULE_TEST__,g={title:`Product/Patterns/PatternCard`,component:t,parameters:{docs:{description:{component:`DEDUPLICATE-LATER: ProfileBoardSection retains its profile card. Routing and recent-board tracking belong to app adapters.`}}},args:{name:`Glider`,grid:o,href:`#glider`,favorite:!1,favoriteCount:12,forkCount:3,onOpen:f(),onFork:f(),onFavorite:f()},render:c(function(e,r){return(0,u.jsx)(t,{...e,sourceBadge:(0,u.jsx)(i,{source:`system`}),metadata:(0,u.jsx)(n,{category:`Spaceships`,rulesetId:`standard`,rulesetLabel:`Conway's Game of Life`,tags:[`moving`],onCategorySelect:f(),onRulesetSelect:f(),onTagSelect:f()}),onFavorite:()=>{e.onFavorite(),r({favorite:!e.favorite,favoriteCount:e.favoriteCount+(e.favorite?-1:1)})}})})},_={},v={args:{favorite:!0}},y={args:{name:`A long descriptive pattern title for a community-created spaceship`}},b={play:async({canvasElement:e})=>{let t=h(e).getAllByRole(`button`).find(e=>e.classList.contains(`explore-favorite-btn`));if(!t)throw Error(`Favorite button is missing.`);await p.click(t),await m(async()=>{await d(t).toHaveTextContent(`13`),await d(t.querySelector(`svg`)).toHaveAttribute(`fill`,`currentColor`)})}},x=[`Default`,`Favorited`,`LongTitle`,`ToggleFavorite`],_.parameters={..._.parameters,docs:{..._.parameters?.docs,source:{originalSource:`{}`,..._.parameters?.docs?.source}}},v.parameters={...v.parameters,docs:{...v.parameters?.docs,source:{originalSource:`{
  args: {
    favorite: true
  }
}`,...v.parameters?.docs?.source}}},y.parameters={...y.parameters,docs:{...y.parameters?.docs,source:{originalSource:`{
  args: {
    name: 'A long descriptive pattern title for a community-created spaceship'
  }
}`,...y.parameters?.docs?.source}}},b.parameters={...b.parameters,docs:{...b.parameters?.docs,source:{originalSource:`{
  play: async ({
    canvasElement
  }): Promise<void> => {
    const canvas = within(canvasElement);
    const favoriteButton = canvas.getAllByRole('button').find(button => button.classList.contains('explore-favorite-btn'));
    if (!favoriteButton) throw new Error('Favorite button is missing.');
    await userEvent.click(favoriteButton);
    await waitFor(async (): Promise<void> => {
      await expect(favoriteButton).toHaveTextContent('13');
      await expect(favoriteButton.querySelector('svg')).toHaveAttribute('fill', 'currentColor');
    });
  }
}`,...b.parameters?.docs?.source}}}})))()}S();export{_ as Default,v as Favorited,y as LongTitle,b as ToggleFavorite,x as __namedExportsOrder,g as default};