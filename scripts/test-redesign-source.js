// Offline regression: inspect contextual official links, without opening them.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const root=path.join(__dirname,'..');
const source=process.argv.includes('--baseline')
  ? require('node:child_process').execFileSync('git',['show','HEAD:js/redesign.js'],{cwd:root,encoding:'utf8'})
  : fs.readFileSync(path.join(root,'js/redesign.js'),'utf8');
const archiveMeta=JSON.parse(fs.readFileSync(path.join(root,'data/estado-fefi.json'),'utf8'));
const context=vm.createContext({state:{},URL,URLSearchParams,META:{},DATA_ERRORS:{},fixedDay:()=> '2026-12-09',esc:s=>s});
const helperStart=source.indexOf('const CLAUSURA_2026_ZONES');
const helpers=helperStart<0?'':source.slice(helperStart,source.indexOf('function hero()',helperStart));
const wiring=source.split(/\r?\n/).filter(line=>line.startsWith('const sourceUrl=')||line.startsWith('function contextualSourceUrl(')).join('\n');
vm.runInContext(helpers+'\n'+wiring,context);
let checks=0;
for(const [zone,slug] of Object.entries({c:'d',i:'i',mat1:'1',mat4:'4'})){
  for(const tournament of ['clausura','apertura']){
    for(const view of ['fixture','resultados','tablas','inicio','ranking']){
      context.state={z:zone,tournament,view};
      const url=new URL(context.contextualSourceUrl());
      const expectedView=view==='fixture'?'fixture-clausura':view==='tablas'?'tablas-'+tournament:'fechas-clausura';
      assert.equal(url.origin,'https://fefi.com.ar');
      assert.equal(url.pathname,'/2026-torneo-anual-baby-futbol/');
      assert.equal(url.searchParams.get('vista'),expectedView,`${zone}/${tournament}/${view}`);
      assert.equal(url.searchParams.get('zona'),zone==='c'&&tournament==='apertura'&&view==='tablas'?'c':slug);
      checks++;
    }
  }
}
if(helpers){
  const zones={c:'d',i:'i',mat1:'1',mat4:'4'};
  context.META=archiveMeta;
  context.DATA_ERRORS=Object.fromEntries(Object.keys(zones).map(z=>[z,{}]));
  assert.equal(context.archiveVerified(false),true);
  assert.equal(context.archiveVerified(false,'2026-11-14'),false);
  assert.equal(context.archiveVerified(true),false);
  for(const [zone,slug] of Object.entries(zones)){
    context.state={z:zone,tournament:'clausura',view:'fixture',cat:'2016'};
    const official=new URL(context.contextualSourceUrl());
    assert.equal(official.searchParams.get('zona'),slug);
    assert.equal(official.searchParams.get('vista'),'fechas-clausura');
    assert.equal(context.fixtureSource(zone).label,'Resultados FEFI');
    const html=context.emptyHero(null);
    assert.match(html,/Clausura 2026 finalizado/);
    const link=new URL(html.match(/href="([^"]+)"/)[1],'https://baby-allboys.vercel.app/');
    assert.equal(link.searchParams.get('zona'),zone);
    assert.equal(link.searchParams.get('vista'),'resultados');
    assert.equal(link.searchParams.get('fecha'),'F15');
    assert.equal(link.searchParams.get('categoria'),'2016');
    context.DATA_ERRORS[zone].results=true;
    assert.equal(context.archiveVerified(false),false);
    assert.match(context.emptyHero(null),/Próxima fecha a confirmar/);
    delete context.DATA_ERRORS[zone].results;
    const meta=context.META.fuentes[zone];
    meta.sin_resultado_publicado.push('F15');
    assert.equal(context.archiveVerified(false),false);
    meta.sin_resultado_publicado.pop();
    const source=meta.fuente_fixture;
    meta.fuente_fixture=source.replace('fechas-clausura','fixture-clausura');
    assert.equal(context.fixtureSource(zone).label,'Fixture FEFI');
    meta.fuente_fixture=source;
  }
  console.log('PASS: 4 official archive links, F15/category preservation, and safeguards for gaps and upcoming play.');
}
assert.match(source,/function sourceNote\(\)[\s\S]*?contextualSourceUrl\(\)/);
assert.match(source,/\$\('#source-info'\)\.innerHTML=[^\n]*contextualSourceUrl\(\)/);
console.log(`PASS: ${checks} zone/tournament/view combinations; 2026 selector, correct fixture/results/table destination and both contextual link consumers.`);
