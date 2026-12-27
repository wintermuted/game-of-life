import{n as e}from"./rolldown-runtime-sJBDdmOt.js";import{C as t,S as n}from"./src-B5u5Poek.js";import{t as r,u as i}from"./src-DuBjakQN.js";import{t as a}from"./jsx-runtime-MKhVqBIO.js";import{f as o,m as s,p as c,r as l}from"./createLucideIcon-CzaSiPRY.js";import{n as u,t as d}from"./withLiveArgs-kX_w5kA8.js";var f,p,m,h,g,_,v,y,b,x,S,C,w,T;function E(){return(E=e((()=>{l(),r(),n(),d(),f=a(),{expect:p,fn:m,userEvent:h,waitFor:g,within:_}=__STORYBOOK_MODULE_TEST__,v={title:`Product/Controls/RulesPanel`,component:i,args:{rules:o,selectedRulesetId:s.id,activeRulesetClassification:s.classification,disabled:!1,embedded:!1,rulesLocked:!1,onRulesChange:m(),onRulesetChange:m()},render:u(function(e,n){let{t:r}=t();return(0,f.jsx)(i,{...e,activeRulesetClassification:e.selectedRulesetId===`custom`?r(`diagnostics.rulesetCustomClassification`):e.activeRulesetClassification,onRulesChange:t=>{e.onRulesChange(t),n({rules:t,selectedRulesetId:`custom`,activeRulesetClassification:r(`diagnostics.rulesetCustomClassification`)})},onRulesetChange:t=>{e.onRulesetChange?.(t);let r=c.find(e=>e.id===t);r&&n({selectedRulesetId:t,rules:r.rules,activeRulesetClassification:r.classification})}})})},y={},b={args:{disabled:!0}},x={args:{rulesLocked:!0}},S={args:{embedded:!0}},C={globals:{locale:`es`}},w={args:{selectedRulesetId:`custom`,rules:{...o,survival2:{...o.survival2,enabled:!1}}},play:async({canvasElement:e})=>{let t=_(e);await h.click(t.getByRole(`checkbox`,{name:/Underpopulation/})),await g(async()=>{await p(t.getByRole(`combobox`)).toHaveValue(`custom`),await p(t.getByRole(`heading`,{name:/\((Custom|Personalizado)\)$/})).toBeInTheDocument()})}},T=[`Default`,`Disabled`,`Locked`,`Embedded`,`Spanish`,`Custom`],y.parameters={...y.parameters,docs:{...y.parameters?.docs,source:{originalSource:`{}`,...y.parameters?.docs?.source}}},b.parameters={...b.parameters,docs:{...b.parameters?.docs,source:{originalSource:`{
  args: {
    disabled: true
  }
}`,...b.parameters?.docs?.source}}},x.parameters={...x.parameters,docs:{...x.parameters?.docs,source:{originalSource:`{
  args: {
    rulesLocked: true
  }
}`,...x.parameters?.docs?.source}}},S.parameters={...S.parameters,docs:{...S.parameters?.docs,source:{originalSource:`{
  args: {
    embedded: true
  }
}`,...S.parameters?.docs?.source}}},C.parameters={...C.parameters,docs:{...C.parameters?.docs,source:{originalSource:`{
  globals: {
    locale: 'es'
  }
}`,...C.parameters?.docs?.source}}},w.parameters={...w.parameters,docs:{...w.parameters?.docs,source:{originalSource:`{
  args: {
    selectedRulesetId: 'custom',
    rules: {
      ...DEFAULT_RULES,
      survival2: {
        ...DEFAULT_RULES.survival2,
        enabled: false
      }
    }
  },
  play: async ({
    canvasElement
  }): Promise<void> => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('checkbox', {
      name: /Underpopulation/
    }));
    await waitFor(async (): Promise<void> => {
      await expect(canvas.getByRole('combobox')).toHaveValue('custom');
      await expect(canvas.getByRole('heading', {
        name: /\\((Custom|Personalizado)\\)$/
      })).toBeInTheDocument();
    });
  }
}`,...w.parameters?.docs?.source}}}})))()}E();export{w as Custom,y as Default,b as Disabled,S as Embedded,x as Locked,C as Spanish,T as __namedExportsOrder,v as default};