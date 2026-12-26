import{n as e}from"./rolldown-runtime-sJBDdmOt.js";import{n as t,t as n}from"./src-BmXr-r68.js";import{h as r}from"./iframe-CiX_G1fl.js";import{n as i,t as a}from"./withLiveArgs-OuaFfILE.js";var o,s,c,l,u,d,f,p,m,h,g,_;function v(){return(v=e((()=>{n(),a(),o=r(),{expect:s,fn:c,userEvent:l,within:u}=__STORYBOOK_MODULE_TEST__,d={title:`Product/Compositions/Patterns/PatternCatalogToolbar`,component:t,parameters:{docs:{description:{component:`Product catalog toolbar combining canonical ToggleGroup, grouping, filters, and sorting. State and URL synchronization belong to the host; not a generic toolbar primitive.`}}},args:{viewMode:`cards`,groupMode:`none`,favoritesOnly:!1,forkedOnly:!1,sortField:`favorites`,sortDirection:`desc`,onViewModeChange:c(),onGroupModeChange:c(),onFavoritesOnlyChange:c(),onForkedOnlyChange:c(),onSortFieldChange:c(),onSortDirectionChange:c()},render:i(function(e,n){return(0,o.jsx)(t,{...e,onViewModeChange:t=>{e.onViewModeChange(t),n({viewMode:t})},onGroupModeChange:t=>{e.onGroupModeChange(t),n({groupMode:t})},onFavoritesOnlyChange:t=>{e.onFavoritesOnlyChange(t),n({favoritesOnly:t})},onForkedOnlyChange:t=>{e.onForkedOnlyChange(t),n({forkedOnly:t})},onSortFieldChange:t=>{e.onSortFieldChange(t),n({sortField:t})},onSortDirectionChange:t=>{e.onSortDirectionChange(t),n({sortDirection:t})}})})},f={},p={args:{viewMode:`table`,groupMode:`category`,sortField:`name`,sortDirection:`asc`}},m={args:{favoritesOnly:!0,forkedOnly:!0}},h={globals:{locale:`es`}},g={play:async({canvasElement:e,args:t})=>{let n=u(e);await l.click(n.getByRole(`button`,{name:`Favorites only`})),await s(t.onFavoritesOnlyChange).toHaveBeenCalledWith(!0),await s(n.getByRole(`button`,{name:`Favorites only`})).toHaveAttribute(`aria-pressed`,`true`)}},_=[`Default`,`GroupedTable`,`Filtered`,`Spanish`,`FilterInteraction`],f.parameters={...f.parameters,docs:{...f.parameters?.docs,source:{originalSource:`{}`,...f.parameters?.docs?.source}}},p.parameters={...p.parameters,docs:{...p.parameters?.docs,source:{originalSource:`{
  args: {
    viewMode: 'table',
    groupMode: 'category',
    sortField: 'name',
    sortDirection: 'asc'
  }
}`,...p.parameters?.docs?.source}}},m.parameters={...m.parameters,docs:{...m.parameters?.docs,source:{originalSource:`{
  args: {
    favoritesOnly: true,
    forkedOnly: true
  }
}`,...m.parameters?.docs?.source}}},h.parameters={...h.parameters,docs:{...h.parameters?.docs,source:{originalSource:`{
  globals: {
    locale: 'es'
  }
}`,...h.parameters?.docs?.source}}},g.parameters={...g.parameters,docs:{...g.parameters?.docs,source:{originalSource:`{
  play: async ({
    canvasElement,
    args
  }): Promise<void> => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('button', {
      name: 'Favorites only'
    }));
    await expect(args.onFavoritesOnlyChange).toHaveBeenCalledWith(true);
    await expect(canvas.getByRole('button', {
      name: 'Favorites only'
    })).toHaveAttribute('aria-pressed', 'true');
  }
}`,...g.parameters?.docs?.source}}}})))()}v();export{f as Default,g as FilterInteraction,m as Filtered,p as GroupedTable,h as Spanish,_ as __namedExportsOrder,d as default};