import{n as e}from"./rolldown-runtime-sJBDdmOt.js";import{t}from"./jsx-runtime-MKhVqBIO.js";import{n,t as r}from"./src-W2vZUkec.js";import{n as i,t as a}from"./withLiveArgs-kX_w5kA8.js";var o,s,c,l,u,d,f,p,m,h,g,_;function v(){return(v=e((()=>{r(),a(),o=t(),{expect:s,fn:c,userEvent:l,within:u}=__STORYBOOK_MODULE_TEST__,d={title:`Product/Compositions/Patterns/PatternCatalogToolbar`,component:n,parameters:{docs:{description:{component:`Product catalog toolbar combining canonical ToggleGroup, grouping, filters, and sorting. State and URL synchronization belong to the host; not a generic toolbar primitive.`}}},args:{viewMode:`cards`,groupMode:`none`,favoritesOnly:!1,forkedOnly:!1,sortField:`favorites`,sortDirection:`desc`,onViewModeChange:c(),onGroupModeChange:c(),onFavoritesOnlyChange:c(),onForkedOnlyChange:c(),onSortFieldChange:c(),onSortDirectionChange:c()},render:i(function(e,t){return(0,o.jsx)(n,{...e,onViewModeChange:n=>{e.onViewModeChange(n),t({viewMode:n})},onGroupModeChange:n=>{e.onGroupModeChange(n),t({groupMode:n})},onFavoritesOnlyChange:n=>{e.onFavoritesOnlyChange(n),t({favoritesOnly:n})},onForkedOnlyChange:n=>{e.onForkedOnlyChange(n),t({forkedOnly:n})},onSortFieldChange:n=>{e.onSortFieldChange(n),t({sortField:n})},onSortDirectionChange:n=>{e.onSortDirectionChange(n),t({sortDirection:n})}})})},f={},p={args:{viewMode:`table`,groupMode:`category`,sortField:`name`,sortDirection:`asc`}},m={args:{favoritesOnly:!0,forkedOnly:!0}},h={globals:{locale:`es`}},g={play:async({canvasElement:e,args:t})=>{let n=u(e);await l.click(n.getByRole(`button`,{name:`Favorites only`})),await s(t.onFavoritesOnlyChange).toHaveBeenCalledWith(!0),await s(n.getByRole(`button`,{name:`Favorites only`})).toHaveAttribute(`aria-pressed`,`true`)}},_=[`Default`,`GroupedTable`,`Filtered`,`Spanish`,`FilterInteraction`],f.parameters={...f.parameters,docs:{...f.parameters?.docs,source:{originalSource:`{}`,...f.parameters?.docs?.source}}},p.parameters={...p.parameters,docs:{...p.parameters?.docs,source:{originalSource:`{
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