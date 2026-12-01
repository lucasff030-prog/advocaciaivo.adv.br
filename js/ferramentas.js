/* IVO Advocacia · ferramentas interativas
   Tudo roda no navegador; nada é enviado sem o visitante tocar em "Enviar pelo WhatsApp".
   window.IVO (injetado pela página): { whatsapp, areas: {slug: nome} } e, no "Organize seu caso", { documentos, ferrs }
   window.IVO_ROTEIRO (js/roteiro.js, só no "Organize seu caso"): perguntas de cada situação (fonte/roteiro.mjs)
   window.ivoOrigem() e window.ivoEvento() vêm de js/site.js (campanha e medição).

   DADOS PÚBLICOS (o visitante nunca os digita). Conferidos em 25/11/2026:
   - tetosAns: limite anual da ANS para planos individuais (sai entre maio e junho de cada ano);
   - prazosAns: prazos de atendimento (RN ANS 566/2022, art. 3º);
   - margemInss: limites de desconto no benefício (Lei 10.820/2003, art. 6º, §§ 5º e 5º-A);
   - tetosInss: teto de juros do consignado do INSS (resoluções do CNPS);
   - TETO_CHEQUE: teto do cheque especial (Resolução CMN 4.765/2019);
   - DIAS_AVISO e DIAS_LIMITE_CORTE: corte de energia (REN ANEEL 1.000/2021, arts. 357 e 360);
   - /assets/dados/bcb-taxas.json: taxas médias do Banco Central (fonte/dados/bcb-taxas.json). */
(function () {
  'use strict';
  var IVO = window.IVO || {};
  var HOJE_MES = (function () { var n = new Date(); return n.getFullYear() + '-' + String(n.getMonth() + 1).padStart(2, '0'); })();

  // ------------------------------------------------------------ utilidades --
  function num(s) {
    if (s == null) return NaN;
    s = String(s).trim().replace(/[R$\s%]/g, '');
    if (!s) return NaN;
    if (s.indexOf(',') > -1) s = s.replace(/\./g, '').replace(',', '.');
    else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
    return parseFloat(s);
  }
  var moeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
  function pct(x, d) { return x.toLocaleString('pt-BR', { minimumFractionDigits: d == null ? 2 : d, maximumFractionDigits: d == null ? 2 : d }) + '%'; }
  function dataLonga(d) { return d.toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }); }
  function dataCurta(d) { return d.toLocaleDateString('pt-BR', { timeZone: 'UTC' }); }
  function mesBR(m) { return m.slice(0, 7).split('-').reverse().join('/'); }
  function lerData(v) { if (!v) return null; var p = v.split('-').map(Number); if (!p[0] || p[0] < 1950 || p[0] > 2100) return null; return new Date(Date.UTC(p[0], p[1] - 1, p[2] || 1)); }
  function hojeUTC() { var n = new Date(); return new Date(Date.UTC(n.getFullYear(), n.getMonth(), n.getDate())); }
  function dias(a, b) { return Math.round((b - a) / 86400000); }
  function maisDias(d, n) { var x = new Date(d); x.setUTCDate(x.getUTCDate() + n); return x; }
  function maisMeses(d, n) { var x = new Date(d), dia = x.getUTCDate(); x.setUTCDate(1); x.setUTCMonth(x.getUTCMonth() + n); var ult = new Date(Date.UTC(x.getUTCFullYear(), x.getUTCMonth() + 1, 0)).getUTCDate(); x.setUTCDate(Math.min(dia, ult)); return x; }
  function mesesEntre(a, b) { var x = a.split('-').map(Number), y = b.split('-').map(Number); return (y[0] - x[0]) * 12 + (y[1] - x[1]) + 1; }
  function plural(n, um, varios) { return n + ' ' + (n === 1 ? um : varios); }
  function linha(rot, val) { return '<div class="resultado__linha"><span>' + rot + '</span><b>' + val + '</b></div>'; }
  function selo(tipo, txt) { return '<span class="resultado__selo selo--' + tipo + '">' + txt + '</span>'; }
  function nota(txt) { return '<p class="resultado__nota">' + txt + '</p>'; }
  function evento(nome, dados) { if (window.ivoEvento) window.ivoEvento(nome, dados); }
  function sai(form, nome) { return form.querySelector('[data-saida="' + nome + '"]'); }
  function wa(msg) {
    var o = window.ivoOrigem ? window.ivoOrigem() : '';
    return 'https://wa.me/' + (IVO.whatsapp || '') + '?text=' + encodeURIComponent(msg + (o ? '\n\n' + o : ''));
  }
  function prepararEnvio(form, msg) {
    Array.prototype.forEach.call(form.querySelectorAll('[data-enviar]'), function (a) {
      a.href = wa(msg); a.target = '_blank';
      a.onclick = function () { evento('whatsapp_clique', { origem: 'ferramenta-' + form.getAttribute('data-ferramenta') }); };
    });
    // Depois do resultado, o botão flutuante da página também leva o resumo (e não a mensagem genérica).
    var flut = document.querySelector('.wa-flutuante');
    if (flut) { flut.href = wa(msg); flut.target = '_blank'; }
    var c = form.querySelector('[data-copiar]');
    if (c) c.onclick = function () {
      var ok = function () { c.textContent = 'Resumo copiado'; setTimeout(function () { c.textContent = 'Copiar resumo'; }, 1800); };
      if (navigator.clipboard) navigator.clipboard.writeText(msg).then(ok, function () {}); else ok();
    };
  }
  // Mostra o resultado. o = { rotulo, numero, linhas, selo, nota, msg }
  function publicar(form, o) {
    var res = form.querySelector('.resultado');
    if (o.rotulo) sai(form, 'rotulo').textContent = o.rotulo;
    sai(form, 'numero').textContent = o.numero;
    sai(form, 'linhas').innerHTML = o.linhas || '';
    sai(form, 'selo').innerHTML = o.selo || '';
    if (o.nota != null) { var n = sai(form, 'nota'); n.textContent = o.nota; n.hidden = !o.nota; }
    res.hidden = false;
    var r = res.getBoundingClientRect();
    if (r.top > window.innerHeight * 0.75 || r.top < 0) res.scrollIntoView({ block: 'start' });
    evento('ferramenta_resultado', { ferramenta: form.getAttribute('data-ferramenta') });
    prepararEnvio(form, o.msg);
  }
  function erro(form, campo, ok) {
    var el = form.querySelector('[name="' + campo + '"]');
    if (!el) return;
    var box = el.closest('.campo');
    if (box) box.classList.toggle('campo--erro', !ok);
    el.setAttribute('aria-invalid', ok ? 'false' : 'true');
    avisar(el, !ok);
    if (!ok) el.focus();
  }
  // Frase curta junto ao campo com problema, além da borda vermelha.
  function avisar(el, ruim) {
    var box = el.closest('.campo'); if (!box) return;
    var m = box.querySelector('.campo__erro'), id = (el.id || el.name || 'campo') + '-erro';
    var desc = (el.getAttribute('aria-describedby') || '').split(' ').filter(function (x) { return x && x !== id; });
    if (ruim) {
      if (!m) { m = document.createElement('span'); m.className = 'campo__erro'; box.appendChild(m); }
      m.id = id;
      m.textContent = el.tagName === 'SELECT' ? 'Escolha o mês e o ano.' : el.type === 'date' ? 'Confira esta data: está em branco ou fora do período possível.' : 'Confira este valor: está em branco ou não confere com os demais.';
      desc.push(id);
    } else if (m) m.remove();
    if (desc.length) el.setAttribute('aria-describedby', desc.join(' ')); else el.removeAttribute('aria-describedby');
  }
  function validar(form, regras) {
    var ok = true;
    regras.slice().reverse().forEach(function (c) { erro(form, c[0], c[1]); if (!c[1]) ok = false; });
    if (!ok) esconderResultado(form);
    return ok;
  }
  // Com dado inválido, o resultado da conta anterior sai da tela (ele não vale para os dados novos).
  function esconderResultado(form) { var res = form.querySelector('.resultado'); if (res) res.hidden = true; }
  // Campos que só aparecem conforme uma resposta: acerta ao abrir a página e quando o navegador
  // a devolve com as respostas anteriores (botão "voltar"), para a resposta e o campo não se desencontrarem.
  function aoAbrir(fn) { fn(); window.addEventListener('pageshow', fn); }
  function marcado(form, nome) { var el = form.querySelector('[name="' + nome + '"]:checked'); return el ? el.value : ''; }
  // Mês e ano em duas listas: devolve "AAAA-MM" ou "".
  function lerMes(form, nome) { var m = form[nome + '_m'].value, a = form[nome + '_a'].value; return m && a ? a + '-' + m : ''; }
  document.querySelectorAll('select[data-ano-min]').forEach(function (s) {
    var min = parseInt(s.getAttribute('data-ano-min'), 10), ano = new Date().getFullYear();
    for (var a = ano; a >= min; a--) { var o = document.createElement('option'); o.value = String(a); o.textContent = String(a); s.appendChild(o); }
  });

  // Feriados nacionais (inclui Sexta-feira Santa e Consciência Negra, nacional desde 2024).
  function pascoa(a) {
    var b = a % 19, c = Math.floor(a / 100), d = a % 100, e = Math.floor(c / 4), f = c % 4,
      g = Math.floor((c + 8) / 25), h = Math.floor((c - g + 1) / 3), i = (19 * b + c - e - h + 15) % 30,
      k = Math.floor(d / 4), l = d % 4, m = (32 + 2 * f + 2 * k - i - l) % 7, n = Math.floor((b + 11 * i + 22 * m) / 451),
      mes = Math.floor((i + m - 7 * n + 114) / 31), dia = ((i + m - 7 * n + 114) % 31) + 1;
    return new Date(Date.UTC(a, mes - 1, dia));
  }
  var cacheFer = {};
  function feriados(ano) {
    if (cacheFer[ano]) return cacheFer[ano];
    var f = ['01-01', '04-21', '05-01', '09-07', '10-12', '11-02', '11-15', '12-25'];
    if (ano >= 2024) f.push('11-20');
    var s = {};
    f.forEach(function (x) { s[ano + '-' + x] = 1; });
    var p = pascoa(ano); p.setUTCDate(p.getUTCDate() - 2);
    s[p.toISOString().slice(0, 10)] = 1;
    return (cacheFer[ano] = s);
  }
  function feriado(d) { return !!feriados(d.getUTCFullYear())[d.toISOString().slice(0, 10)]; }
  function util(d) { var w = d.getUTCDay(); return w !== 0 && w !== 6 && !feriado(d); }
  function somarUteis(d, n) { var x = new Date(d); while (n > 0) { x.setUTCDate(x.getUTCDate() + 1); if (util(x)) n--; } return x; }

  // ================================================================ SAÚDE ==
  // ------------------------------------------------- reajuste do plano --
  var tetosAns = [ // ciclos de maio a abril (ANS, planos individuais e familiares)
    { de: '2018-05', ate: '2019-04', teto: 10 },
    { de: '2019-05', ate: '2020-04', teto: 7.35 },
    { de: '2020-05', ate: '2021-04', teto: 8.14 },
    { de: '2021-05', ate: '2022-04', teto: -8.19 },
    { de: '2022-05', ate: '2023-04', teto: 15.5 },
    { de: '2023-05', ate: '2024-04', teto: 9.63 },
    { de: '2024-05', ate: '2025-04', teto: 6.91 },
    { de: '2025-05', ate: '2026-04', teto: 6.06 },
    { de: '2026-05', ate: '2027-04', teto: 5.11 },
  ];
  var trocaDeFaixa = [19, 24, 29, 34, 39, 44, 49, 54, 59]; // RN ANS 563/2022, que substituiu a RN 63/2003 (contratos desde 2004)
  var ROTULO_REAJUSTE = 'Aumento aplicado';
  function reajuste(form) {
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var a = num(form.antes.value), d = num(form.depois.value), mes = lerMes(form, 'mes'), tipo = marcado(form, 'tipo'), idade = Math.round(num(form.idade.value));
      if (!validar(form, [['antes', a > 0], ['depois', d > 0], ['mes_m', !!mes && mes <= HOJE_MES]])) return;
      var faixa = form.faixa.checked, idadeDeTroca = !faixa && trocaDeFaixa.indexOf(idade) > -1;
      var p = (d / a - 1) * 100, ciclo = null;
      tetosAns.forEach(function (c) { if (mes >= c.de && mes <= c.ate) ciclo = c; });
      var html = linha('Mensalidade antes', moeda.format(a)) + linha('Mensalidade depois', moeda.format(d)) + linha(d < a ? 'Redução por mês' : 'Diferença por mês', moeda.format(Math.abs(d - a)));
      var nomeCiclo = ciclo ? 'maio/' + ciclo.de.slice(0, 4) + ' a abril/' + ciclo.ate.slice(0, 4) : '';
      var acima = ciclo && p > ciclo.teto + 0.005, limite = ciclo ? a * (1 + ciclo.teto / 100) : 0;
      if (ciclo) html += linha('Limite da ANS para planos individuais (' + nomeCiclo + ')', pct(ciclo.teto));
      if (acima) {
        var n = Math.min(12, Math.max(1, mesesEntre(mes, HOJE_MES)));
        html += linha('Mensalidade se o aumento fosse o limite', moeda.format(limite)) + linha('Cobrado acima do limite por mês', moeda.format(d - limite));
        if (tipo === 'individual' && !faixa) html += linha('Acima do limite desde o aumento (' + plural(n, 'mês', 'meses') + ')', moeda.format((d - limite) * n));
      }
      var s = '', txt = '', caiu = p < -0.005;
      if (caiu) s = (ciclo && ciclo.teto < 0 && (tipo === 'individual' || tipo === 'ns') && acima) ? selo('atencao', 'Redução menor que a fixada pela ANS para o período') : selo('ok', 'A mensalidade diminuiu: não há aumento a comparar');
      else if (!ciclo) s = selo('neutro', 'Sem limite da ANS cadastrado para esse mês');
      else if (faixa) s = selo('neutro', 'Aumento com mudança de faixa de idade: segue regras próprias');
      else if (tipo === 'individual') s = acima ? selo('atencao', 'Aumento acima do limite da ANS para o período') : selo('ok', 'Aumento dentro do limite da ANS');
      else if (tipo === 'ns') s = acima ? selo('atencao', 'Acima do limite da ANS, se o plano for individual') : selo('ok', 'Dentro do limite da ANS');
      else s = ciclo.teto > 0 && p > ciclo.teto * 2 ? selo('atencao', 'Mais que o dobro do limite dos planos individuais') : selo('neutro', 'Plano coletivo: o limite da ANS não se aplica');
      if (tipo === 'individual') txt = 'Planos contratados diretamente com a operadora: o aumento anual não pode passar do limite autorizado pela ANS para o período (maio a abril).';
      else if (tipo === 'ns') txt = 'O limite da ANS vale para planos contratados diretamente com a operadora. Se o plano veio pela empresa ou por associação, ele serve só de referência. O tipo do plano consta do contrato e da carteirinha.';
      else txt = 'Planos coletivos não têm limite da ANS, mas o aumento deve seguir o contrato e ser justificado pela operadora. Contratos com menos de 30 pessoas recebem um reajuste único por operadora. O limite dos planos individuais aparece só como referência.';
      if (idade >= 60) txt += ' A partir dos 60 anos, contratos assinados desde 2004 não podem ter aumento por mudança de faixa de idade: a última faixa começa aos 59 anos.';
      else if (idadeDeTroca) txt += ' Aos ' + idade + ' anos também pode haver aumento por mudança de faixa de idade. Se o aumento veio no mês do aniversário, marque essa opção e refaça a conta.';
      else if (faixa) txt += ' Mudança de faixa de idade: nos contratos assinados desde 2004, as trocas ocorrem aos 19, 24, 29, 34, 39, 44, 49, 54 e 59 anos, a última faixa não pode custar mais que seis vezes a primeira, e o STJ exige percentuais previstos no contrato e razoáveis (Tema 952).';
      var nomes = { individual: 'contratado direto com a operadora', empresarial: 'empresarial', adesao: 'coletivo por adesão', ns: 'de tipo que não sei' };
      publicar(form, {
        rotulo: caiu ? 'Redução aplicada' : ROTULO_REAJUSTE, numero: pct(Math.abs(p) < 0.005 ? 0 : (caiu ? -p : p)), linhas: html, selo: s, nota: txt,
        msg: 'Olá, equipe IVO. Usei a calculadora de reajuste do plano de saúde no site.\n\nPlano ' + nomes[tipo] + '. A mensalidade passou de ' + moeda.format(a) + ' para ' + moeda.format(d) + ' em ' + mesBR(mes) + ' (' + pct(p) + ').' + (idade > 0 ? ' Idade: ' + idade + ' anos.' : '') + (form.faixa.checked ? ' O aumento veio no mês do aniversário.' : '') + (ciclo ? ' Limite da ANS no período: ' + pct(ciclo.teto) + '.' : '') + '\n\nGostaria de conversar sobre o reajuste.',
      });
    });
  }

  // ------------------------------------------------ prazo do plano (ANS) --
  var prazosAns = { // RN 566/2022, art. 3º, dias úteis
    basica: [7, 'consulta básica (clínica médica, pediatria, ginecologia, obstetrícia ou cirurgia geral)'],
    especialista: [14, 'consulta nas demais especialidades médicas'],
    terapia: [10, 'sessão com psicólogo, fonoaudiólogo, fisioterapeuta, nutricionista ou terapeuta ocupacional'],
    odonto: [7, 'consulta ou procedimento odontológico'],
    laboratorio: [3, 'exame de laboratório'],
    exame: [10, 'exame ou terapia em ambulatório'],
    onco: [10, 'radioterapia, hemoterapia ou quimioterapia oral domiciliar'],
    hospitaldia: [10, 'atendimento em hospital-dia'],
    alta: [21, 'procedimento de alta complexidade'],
    internacao: [21, 'internação eletiva'],
    urgencia: [0, 'urgência e emergência'],
  };
  function prazoPlano(form) {
    var caixaAt = form.querySelector('[data-atendimento]');
    function sincAt() { if (caixaAt) caixaAt.hidden = marcado(form, 'atendido') !== 'sim'; }
    form.addEventListener('change', function (e) { if (e.target.name === 'atendido') sincAt(); });
    aoAbrir(sincAt);
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var d = lerData(form.data.value), tipo = form.tipo.value, atendido = marcado(form, 'atendido'), h = hojeUTC();
      var da = atendido === 'sim' ? lerData(form.atendimento.value) : null;
      if (!validar(form, [['data', !!d && d <= h], ['atendimento', atendido !== 'sim' || (!!da && !!d && da >= d && da <= h)]])) return;
      var pz = prazosAns[tipo], html = linha('Tipo de atendimento', pz[1].charAt(0).toUpperCase() + pz[1].slice(1)) + linha('Pedido feito em', dataCurta(d)), s, lim = null, numero, situacao;
      if (da) html += linha('Atendimento em', dataCurta(da));
      if (pz[0] === 0) {
        numero = 'Imediato';
        html += linha('Prazo da ANS', 'atendimento imediato');
        s = selo('atencao', 'Urgência e emergência devem ser atendidas na hora');
        situacao = da ? ' Fui atendido em ' + dataCurta(da) + '.' : ' Ainda não fui atendido.';
      } else {
        lim = somarUteis(d, pz[0]);
        numero = dataLonga(lim);
        html += linha('Prazo da ANS', pz[0] + ' dias úteis');
        if (da && da > lim) { html += linha('Dias corridos além do prazo', String(dias(lim, da))); s = selo('atencao', 'O atendimento veio depois do prazo da ANS'); situacao = ' Fui atendido em ' + dataCurta(da) + ', ' + plural(dias(lim, da), 'dia', 'dias') + ' depois do prazo.'; }
        else if (da) { s = selo('ok', 'O atendimento ocorreu dentro do prazo da ANS'); situacao = ' Fui atendido em ' + dataCurta(da) + ', dentro do prazo.'; }
        else if (h > lim) { html += linha('Dias corridos além do prazo', String(dias(lim, h))); s = selo('atencao', 'Prazo da ANS ultrapassado'); situacao = ' Ainda não fui atendido.'; }
        else { html += linha('Dias corridos até o limite', String(dias(h, lim))); s = selo('ok', 'Ainda dentro do prazo da ANS'); situacao = ' Ainda não fui atendido.'; }
      }
      s += nota('O prazo vale para qualquer profissional ou serviço da rede do plano na sua cidade, e não para um médico ou hospital específico. Se o prazo passou, registre reclamação na operadora (anote o protocolo) e na ANS, pelo telefone 0800 701 9656 ou pelo site da agência.');
      publicar(form, {
        numero: numero, linhas: html, selo: s,
        msg: 'Olá, equipe IVO. Usei a ferramenta de prazo do plano de saúde no site.\n\nPedi ' + pz[1] + ' em ' + dataCurta(d) + '. ' + (lim ? 'O prazo da ANS (' + pz[0] + ' dias úteis) termina em ' + dataCurta(lim) + '.' : 'É caso de urgência.') + situacao + '\n\nGostaria de conversar sobre o caso.',
      });
    });
  }

  // ------------------------------------------------- carência do plano --
  var carencias = { // Lei 9.656/1998, art. 12, V, e art. 11
    urgencia: ['24 horas', 'urgência e emergência', function (d) { return maisDias(d, 1); }],
    geral: ['180 dias', 'consultas, exames, internações e cirurgias', function (d) { return maisDias(d, 180); }],
    parto: ['300 dias', 'parto', function (d) { return maisDias(d, 300); }],
    preexistente: ['24 meses', 'procedimentos de alta complexidade ligados a doença preexistente', function (d) { return maisMeses(d, 24); }],
  };
  function carencia(form) {
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var d = lerData(form.data.value), tipo = marcado(form, 'tipo'), h = hojeUTC();
      if (!validar(form, [['data', !!d && d <= h]])) return;
      var c = carencias[tipo], fim = c[2](d), cumprida = h >= fim;
      var html = linha('Início do plano', dataCurta(d)) + linha('Dias desde o início do plano', String(dias(d, h)));
      html += linha('Urgência e emergência (24 horas)', dataCurta(carencias.urgencia[2](d))) + linha('Consultas, exames, internações e cirurgias (180 dias)', dataCurta(carencias.geral[2](d))) + linha('Parto (300 dias)', dataCurta(carencias.parto[2](d))) + linha('Doença preexistente declarada (24 meses)', dataCurta(carencias.preexistente[2](d)));
      var s = cumprida ? selo('ok', 'Prazo máximo de carência já cumprido') : selo('neutro', 'Ainda dentro do prazo máximo de carência (' + plural(dias(h, fim), 'dia', 'dias') + ')');
      if (tipo === 'urgencia') s += nota('Passadas 24 horas do início do contrato, a carência não pode impedir o atendimento de urgência e emergência. O STJ considera abusiva a cláusula que prevê prazo maior (Súmula 597).');
      if (tipo === 'preexistente') s += nota('A restrição de até 24 meses vale apenas para procedimentos de alta complexidade, cirurgias e leitos de alta tecnologia ligados à doença declarada na contratação. Consultas, exames simples e urgências não entram. Se a operadora não exigiu exames antes da contratação, cabe a ela provar que você sabia da doença (Súmula 609 do STJ).');
      if (cumprida && tipo !== 'preexistente') s += nota('Se o plano negou o atendimento alegando carência depois dessa data, guarde a negativa por escrito, com o motivo, que a operadora deve fornecer mesmo sem pedido, e o número de protocolo.');
      publicar(form, {
        numero: dataLonga(fim), linhas: html, selo: s,
        msg: 'Olá, equipe IVO. Usei a ferramenta de carência do plano de saúde no site.\n\nMeu plano começou em ' + dataCurta(d) + '. Preciso de ' + c[1] + '. A carência máxima da lei (' + c[0] + ') ' + (cumprida ? 'terminou' : 'termina') + ' em ' + dataCurta(fim) + '.\n\nGostaria de conversar sobre o caso.',
      });
    });
  }

  // ============================================================= BANCÁRIO ==
  // Devolução em dobro: o STJ fixou em recurso repetitivo (Tema 929, acórdão de 03/11/2026) que ela não
  // depende de prova de má-fé. A tese veio sem a limitação de data que o EAREsp 676.608 trazia (março de 2021), como
  // confirmou o escritório em 01/12/2026; por isso a ferramenta não separa mais as cobranças por data.
  var NOTA_DOBRO = 'O STJ fixou, no Tema 929, que a devolução em dobro não depende de prova de má-fé: basta que a cobrança contrarie a boa-fé, salvo engano justificável. O cabimento depende da análise dos documentos e dos prazos de cada caso.';

  // ------------------------------------------- descontos não autorizados --
  function descontos(form) {
    var fim = form.querySelector('[data-fim]');
    function sincFim() { fim.hidden = marcado(form, 'continua') !== 'nao'; }
    form.addEventListener('change', function (e) { if (e.target.name === 'continua') sincFim(); });
    aoAbrir(sincFim);
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var v = num(form.valor.value), ini = lerMes(form, 'inicio'), cont = marcado(form, 'continua') !== 'nao', f = cont ? HOJE_MES : lerMes(form, 'fim');
      if (!validar(form, [['valor', v > 0], ['inicio_m', !!ini && ini <= HOJE_MES], ['fim_m', cont || (!!f && f >= ini)]])) return;
      if (f > HOJE_MES) f = HOJE_MES;
      var n = Math.max(0, mesesEntre(ini, f));
      var total = v * n;
      var tipos = { emprestimo: 'empréstimo consignado', cartao: 'cartão consignado (RMC/RCC)', associacao: 'mensalidade de associação ou sindicato', outro: 'origem que não sei identificar' };
      var ondes = { inss: 'no benefício do INSS', salario: 'no salário', conta: 'na conta bancária' };
      var tipo = marcado(form, 'tipo'), onde = marcado(form, 'onde');
      var html = linha('Meses com desconto', String(n)) + linha('Valor de cada desconto', moeda.format(v)) + linha('Referência em dobro (art. 42 do CDC)', moeda.format(total * 2));
      var dica = onde === 'inss'
        ? 'Baixe no Meu INSS o "Extrato de empréstimos" e o "Extrato de pagamento" e guarde. Eles mostram quem fez o desconto e desde quando.'
        : onde === 'salario' ? 'Separe os contracheques com os descontos e peça ao setor de pessoal a relação de consignações.' : 'Separe os extratos da conta com os descontos. Eles são a principal prova do caso.';
      publicar(form, {
        numero: moeda.format(total), linhas: html, selo: (cont ? selo('atencao', 'O desconto continua todo mês') : '') + nota(dica),
        nota: 'Referência aritmética, sem correção monetária e juros. ' + NOTA_DOBRO,
        msg: 'Olá, equipe IVO. Usei a ferramenta de descontos não autorizados no site.\n\nTenho um desconto de ' + tipos[tipo] + ' ' + ondes[onde] + ' que não reconheço: ' + moeda.format(v) + ' por mês, desde ' + mesBR(ini) + (cont ? ', e continua.' : ' até ' + mesBR(f) + '.') + '\nTotal descontado: ' + moeda.format(total) + ' em ' + plural(n, 'mês', 'meses') + '.\n\nGostaria de conversar sobre o caso.',
      });
    });
  }

  // ------------------------------------------- margem consignável (INSS) --
  // % do benefício. Aposentadoria e pensão: 35 + 5 + 5 (Lei 10.820/2003, art. 6º, § 5º).
  // BPC/LOAS: 30 para empréstimos + 5 para cartão (art. 6º, § 5º-A).
  var margemInss = { comum: { emprestimo: 35, cartoes: 10, cada: 5 }, bpc: { emprestimo: 30, cartoes: 5, cada: 5 } };
  function margem(form) {
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var B = num(form.beneficio.value), E = num(form.emprestimo.value) || 0, R1 = num(form.rmc.value) || 0, R2 = num(form.rcc.value) || 0, T = E + R1 + R2;
      var bpc = marcado(form, 'beneficiotipo') === 'bpc', m = bpc ? margemInss.bpc : margemInss.comum;
      if (!validar(form, [['beneficio', B > 0], ['emprestimo', T > 0 && T < B]])) return;
      var limE = B * m.emprestimo / 100, limC = B * m.cartoes / 100, limCada = B * m.cada / 100, limT = limE + limC, totalPct = m.emprestimo + m.cartoes;
      var temCartao = R1 + R2 > 0;
      var html = linha('Valor do benefício', moeda.format(B)) + linha('Total descontado por mês', moeda.format(T)) + linha('Limite total da lei (' + totalPct + '%)', moeda.format(limT));
      html += linha('Empréstimos: ' + pct(E / B * 100, 1) + ' do benefício', moeda.format(E) + ' de até ' + moeda.format(limE));
      if (temCartao && !bpc) html += linha('Cartão de crédito (RMC): ' + pct(R1 / B * 100, 1), moeda.format(R1) + ' de até ' + moeda.format(limCada)) + linha('Cartão de benefício (RCC): ' + pct(R2 / B * 100, 1), moeda.format(R2) + ' de até ' + moeda.format(limCada));
      if (temCartao && bpc) html += linha('Cartões (RMC e RCC): ' + pct((R1 + R2) / B * 100, 1), moeda.format(R1 + R2) + ' de até ' + moeda.format(limC));
      var excessos = [];
      if (temCartao) {
        if (E > limE + 0.005) excessos.push(['empréstimos', E - limE]);
        if (bpc) { if (R1 + R2 > limC + 0.005) excessos.push(['cartões', R1 + R2 - limC]); }
        else {
          if (R1 > limCada + 0.005) excessos.push(['cartão de crédito (RMC)', R1 - limCada]);
          if (R2 > limCada + 0.005) excessos.push(['cartão de benefício (RCC)', R2 - limCada]);
        }
      } else if (T > limT + 0.005) excessos.push(['todos os descontos somados', T - limT]); // sem separar os cartões, vale o limite total
      excessos.forEach(function (x) { html += linha('Acima do limite em ' + x[0], moeda.format(x[1]) + ' por mês'); });
      var s = excessos.length ? selo('atencao', 'Descontos acima da margem prevista em lei') : selo('ok', 'Descontos dentro da margem prevista em lei');
      if (!temCartao && !excessos.length && E > limE + 0.005) s += nota('Os descontos passam de ' + m.emprestimo + '% do benefício, limite dos empréstimos, mas ficam dentro do limite total de ' + totalPct + '%, que inclui os cartões. Confira no extrato do Meu INSS se parte desse valor é de cartão (RMC ou RCC).');
      if (marcado(form, 'beneficiotipo') === 'ns') s += nota('Como o tipo do benefício não foi informado, a conta usa a regra de aposentadorias e pensões (limite total de 45%). No BPC (LOAS), o limite total é de 35%.');
      s += nota('O limite é calculado sobre o benefício depois dos descontos obrigatórios, como imposto de renda e pensão alimentícia. Se você tem esses descontos, a margem real é um pouco menor. Estar dentro da margem não torna válido um contrato que você não fez.');
      publicar(form, {
        numero: pct(T / B * 100, 1) + ' do benefício', linhas: html, selo: s,
        nota: 'Lei 10.820/2003, art. 6º, §§ 5º e 5º-A. Contratos assinados entre 19/05/2026 e 31/08/2026 seguiram um limite total de 40%, que vigorou nesse período.',
        msg: 'Olá, equipe IVO. Usei a ferramenta de limite de descontos no benefício do INSS no site.\n\nBenefício' + (bpc ? ' (BPC/LOAS)' : '') + ' de ' + moeda.format(B) + '. Descontos por mês: ' + moeda.format(E) + ' de empréstimos' + (R1 ? ', ' + moeda.format(R1) + ' de cartão de crédito (RMC)' : '') + (R2 ? ', ' + moeda.format(R2) + ' de cartão de benefício (RCC)' : '') + '. Total: ' + moeda.format(T) + ' (' + pct(T / B * 100, 1) + ' do benefício).' + (excessos.length ? ' Passa do limite da lei.' : '') + '\n\nGostaria de conversar sobre o caso.',
      });
    });
  }

  // ------------------------------------------------------ juros × média BCB --
  var bcb = null;
  function carregarBcb() {
    if (bcb) return Promise.resolve(bcb);
    return fetch('/assets/dados/bcb-taxas.json').then(function (r) { return r.json(); }).then(function (j) { return (bcb = j); });
  }
  var nomesCredito = { pessoal: 'crédito pessoal não consignado', inss: 'consignado do INSS', publico: 'consignado de servidor público', privado: 'consignado de empresa privada', veiculo: 'financiamento de veículo', parcelado: 'parcelamento da fatura do cartão', cheque: 'cheque especial' };
  // Teto de juros do empréstimo consignado do INSS, % ao mês, por data de início (resoluções do CNPS).
  var tetosInss = [['2022-12-13', 2.14], ['2023-03-15', 1.70], ['2023-03-30', 1.97], ['2023-08-21', 1.91], ['2023-10-23', 1.84], ['2023-12-13', 1.80], ['2024-01-24', 1.76], ['2024-03-11', 1.72], ['2024-05-08', 1.68], ['2024-06-05', 1.66], ['2025-01-17', 1.80], ['2025-04-04', 1.85]];
  // Maior teto que valeu em algum dia do mês (a ferramenta não pergunta o dia da contratação).
  function tetoInssDoMes(mes) {
    if (mes < '2023-01') return null;
    var maior = null;
    tetosInss.forEach(function (t, k) {
      var ini = t[0], fim = tetosInss[k + 1] ? tetosInss[k + 1][0] : '9999-12-31';
      if (ini <= mes + '-31' && fim > mes + '-01') maior = maior == null ? t[1] : Math.max(maior, t[1]);
    });
    return maior;
  }
  var TETO_CHEQUE = 8; // % ao mês, desde 06/01/2020 (Resolução CMN 4.765/2019)
  function taxaPrice(V, P, n) {
    if (P * n <= V) return 0;
    var lo = 1e-7, hi = 1;
    for (var k = 0; k < 200; k++) {
      var i = (lo + hi) / 2, pm = V * i / (1 - Math.pow(1 + i, -n));
      if (pm > P) hi = i; else lo = i;
    }
    return (lo + hi) / 2;
  }
  function juros(form) {
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var V = num(form.valor.value), P = num(form.parcela.value), n = Math.round(num(form.n.value)), mes = lerMes(form, 'mes'), tipo = form.tipo.value;
      if (!validar(form, [['valor', V > 0], ['parcela', P > 0 && P < V && (!(n > 0) || P * n > V)], ['n', n > 0 && n <= 420], ['mes_m', !!mes && mes <= HOJE_MES]])) return;
      var i = taxaPrice(V, P, n), ia = Math.pow(1 + i, 12) - 1;
      var base = linha('Equivalente ao ano', pct(ia * 100)) + linha('Total a pagar', moeda.format(P * n)) + linha('Juros totais', moeda.format(Math.max(0, P * n - V)));
      var teto = tipo === 'inss' ? tetoInssDoMes(mes) : tipo === 'cheque' && mes >= '2020-02' ? TETO_CHEQUE : null, sTeto = '', resumoTeto = '';
      if (teto != null) {
        base += linha(tipo === 'inss' ? 'Teto do consignado do INSS em ' + mesBR(mes) : 'Teto do cheque especial', pct(teto) + ' ao mês');
        if (i * 100 > teto + 0.02) { sTeto = selo('atencao', 'Taxa acima do teto oficial') + ' '; resumoTeto = '\nTeto oficial no período: ' + pct(teto) + ' a.m. A taxa calculada está acima.'; }
      }
      var cab = 'Olá, equipe IVO. Usei a calculadora de juros no site.\n\nEmpréstimo (' + (tipo === 'ns' ? 'tipo que não sei' : nomesCredito[tipo]) + ') de ' + moeda.format(V) + ' em ' + n + ' parcelas de ' + moeda.format(P) + ', contratado em ' + mesBR(mes) + '.\nTaxa calculada: ' + pct(i * 100) + ' a.m. (' + pct(ia * 100) + ' a.a.).' + resumoTeto;
      function fim(html, s, resumoRef) { publicar(form, { numero: pct(i * 100) + ' ao mês', linhas: html, selo: sTeto + s, msg: cab + resumoRef + '\n\nGostaria que analisassem o contrato.' }); }
      carregarBcb().then(function (todas) {
        var chave = tipo === 'ns' ? 'pessoal' : tipo, serie = todas[chave] || {};
        var meses = Object.keys(serie).sort(), mesRef = serie[mes] != null ? mes : (mes > meses[meses.length - 1] ? meses[meses.length - 1] : null);
        var ref = mesRef ? serie[mesRef] / 100 : null, html = base, s = '', resumoRef = '';
        if (ref) {
          var fonte = nomesCredito[chave] + ', ' + mesBR(mesRef);
          var pRef = V * ref / (1 - Math.pow(1 + ref, -n)), razao = i / ref, vezes = razao.toLocaleString('pt-BR', { maximumFractionDigits: 2 });
          html += linha('Média do Banco Central (' + fonte + ')', pct(ref * 100) + ' ao mês') +
            linha('Parcela se fosse a taxa média', moeda.format(pRef)) +
            linha('Diferença no total pago', moeda.format(Math.max(0, (P - pRef) * n))) +
            linha('Relação com a média', vezes + (Math.round(razao * 100) / 100 >= 2 ? ' vezes' : ' vez') + ' a média');
          s = razao > 1.5 ? selo('atencao', 'Taxa acima de 1,5 vez a média de mercado') : razao > 1 ? selo('neutro', 'Taxa acima da média, em menos de 1,5 vez') : selo('ok', 'Taxa igual ou abaixo da média');
          if (mesRef !== mes) s += nota('O Banco Central ainda não divulgou a média de ' + mesBR(mes) + '. A comparação usa a última disponível (' + mesBR(mesRef) + ').');
          if (tipo === 'ns') s += nota('Como o tipo não foi informado, a comparação usa o crédito pessoal. Se a parcela é descontada do benefício ou do salário, o empréstimo é consignado e a média é bem menor: refaça a conta com o tipo certo.');
          resumoRef = '\nMédia do Banco Central: ' + pct(ref * 100) + ' a.m. (' + fonte + '). Relação: ' + vezes + 'x.';
        } else {
          html += linha('Média do Banco Central', 'sem dado para o mês');
        }
        fim(html, s, resumoRef);
      }, function () { fim(base + linha('Média do Banco Central', 'não foi possível carregar'), nota('Sem conexão para carregar as médias do Banco Central. A taxa do contrato acima está correta; tente de novo para ver a comparação.'), ''); });
    });
  }

  // =========================================================== CONSUMIDOR ==
  // ------------------------------------------------------- conta de luz --
  function luz(form) {
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var atual = num(form.atual.value), valor = num(form.valor.value);
      var ant = Array.prototype.map.call(form.querySelectorAll('[data-mes]'), function (i) { return num(i.value); }).filter(function (x) { return x > 0; });
      if (!validar(form, [['atual', atual > 0], ['m1', ant.length > 0]])) return;
      var media = ant.reduce(function (a, b) { return a + b; }, 0) / ant.length, dif = (atual / media - 1) * 100;
      var html = linha('Consumo da conta contestada', Math.round(atual) + ' kWh') + linha(ant.length === 1 ? 'Consumo do mês anterior' : 'Média dos ' + ant.length + ' meses anteriores', Math.round(media) + ' kWh') + linha('Diferença', Math.round(atual - media) + ' kWh');
      if (valor > 0) html += linha('Valor da conta contestada', moeda.format(valor)) + linha('Valor proporcional à sua média', moeda.format(valor * media / atual));
      var s = dif >= 50 ? selo('atencao', 'Consumo muito acima da sua média') : dif >= 20 ? selo('neutro', 'Consumo acima da sua média') : dif <= -20 ? selo('neutro', 'Consumo abaixo da sua média') : selo('ok', 'Consumo próximo da sua média');
      var txt = 'Mudanças na casa (novo morador, ar-condicionado, chuveiro elétrico) explicam parte das variações. Guarde as faturas e registre reclamação na distribuidora, com protocolo.';
      if (form.recuperacao.checked) txt += ' Cobrança de recuperação de consumo: a distribuidora deve seguir o procedimento da ANEEL, com termo de ocorrência e direito de contestação. Você tem 15 dias, contados do recebimento do termo, para pedir perícia no medidor. Peça cópia de todos os documentos da inspeção.';
      if (form.corte.checked) s += ' ' + selo('atencao', 'Aviso de corte') + nota('Confira os prazos na ferramenta <a href="/ferramentas/corte-de-energia/">Corte de energia por conta atrasada</a>.');
      publicar(form, {
        numero: (dif >= 0 ? '+' : '') + pct(dif, 0), linhas: html, selo: s, nota: txt,
        msg: (form.corte.checked ? 'URGENTE · ' : '') + 'Olá, equipe IVO. Usei a ferramenta da conta de luz no site.\n\nA conta contestada marcou ' + Math.round(atual) + ' kWh' + (valor > 0 ? ' (' + moeda.format(valor) + ')' : '') + '. A média dos meses anteriores é ' + Math.round(media) + ' kWh (' + (dif >= 0 ? '+' : '') + pct(dif, 0) + ').' + (form.recuperacao.checked ? ' A conta cobra recuperação de consumo.' : '') + (form.corte.checked ? ' Recebi aviso de corte.' : '') + '\n\nGostaria de conversar sobre o caso.',
      });
    });
  }

  // --------------------------------------------------- corte de energia --
  var DIAS_AVISO = 15, DIAS_LIMITE_CORTE = 90; // REN ANEEL 1.000/2021, arts. 360 e 357
  var semana = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
  function diaProibido(d) { // REN 1.000/2021, art. 359, e Lei 14.015/2020
    var w = d.getUTCDay();
    if (w === 5 || w === 6 || w === 0) return semana[w];
    if (feriado(d)) return 'feriado';
    if (feriado(maisDias(d, 1))) return 'véspera de feriado';
    return '';
  }
  function corte(form) {
    var cxAviso = form.querySelector('[data-aviso]'), cxCorte = form.querySelector('[data-cortou]');
    function sincDatas() { cxAviso.hidden = marcado(form, 'aviso') !== 'sim'; cxCorte.hidden = marcado(form, 'cortou') !== 'sim'; }
    form.addEventListener('change', function (e) { if (e.target.name === 'aviso' || e.target.name === 'cortou') sincDatas(); });
    aoAbrir(sincDatas);
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var venc = lerData(form.venc.value), aviso = marcado(form, 'aviso'), dAviso = aviso === 'sim' ? lerData(form.dataaviso.value) : null;
      var cortou = marcado(form, 'cortou') === 'sim', dCorte = cortou ? lerData(form.datacorte.value) : null, h = hojeUTC();
      if (!validar(form, [['venc', !!venc && venc <= h], ['dataaviso', aviso !== 'sim' || !dAviso || dAviso <= h], ['datacorte', !cortou || !dCorte || (dCorte >= venc && dCorte <= h)]])) return;
      var limite = maisDias(venc, DIAS_LIMITE_CORTE), minimo = dAviso ? maisDias(dAviso, DIAS_AVISO) : null, passou = h > limite;
      var html = linha('Vencimento da conta', dataCurta(venc)) + linha('Dias de atraso', String(dias(venc, h)));
      if (minimo) html += linha('Aviso recebido em', dataCurta(dAviso)) + linha('Corte não pode ocorrer antes de', dataCurta(minimo));
      var problemas = [], s = '';
      if (cortou) {
        if (dCorte) {
          html += linha('Corte feito em', dataCurta(dCorte) + ' (' + semana[dCorte.getUTCDay()] + ')');
          var dp = diaProibido(dCorte);
          if (dp) problemas.push('o corte foi feito em dia proibido (' + dp + ')');
          if (dCorte > limite) problemas.push('o corte foi feito mais de 90 dias depois do vencimento');
          if (minimo && dCorte < minimo) problemas.push('o corte foi feito menos de 15 dias depois do aviso');
        }
        if (aviso === 'nao') problemas.push('não houve aviso prévio');
        s = problemas.length ? selo('atencao', 'Há sinais de corte irregular') + nota('Pelo que você informou, ' + problemas.join('; ') + '. Guarde a fatura, o aviso (se houver) e o protocolo da reclamação.' + (aviso === 'nao' ? ' Sem aviso prévio, a taxa de religação não é devida.' : '')) : selo('neutro', 'Os prazos informados foram respeitados');
      } else {
        if (passou) s = selo('ok', 'Passaram 90 dias do vencimento: o corte por essa conta não é mais permitido');
        else if (aviso === 'nao') s = selo('neutro', 'Sem aviso prévio, o corte não pode ser feito');
        else if (minimo && h < minimo) s = selo('neutro', 'O corte ainda não pode ser feito');
        else s = selo('atencao', 'O corte por essa conta ainda é permitido');
        s += nota('O corte só pode ser feito das 8h às 18h e não pode começar na sexta-feira, no sábado, no domingo, em feriado ou na véspera de feriado.');
      }
      if (passou) s += nota('A dívida continua existindo e pode ser cobrada por outros meios, mas não justifica mais a suspensão do fornecimento.');
      if (form.recuperacao.checked) s += nota('Dívida de recuperação de consumo: o STJ só admite o corte quando a irregularidade foi apurada com direito de defesa do consumidor, e apenas pelo consumo dos 90 dias anteriores à constatação (Tema 699).');
      publicar(form, {
        numero: dataLonga(limite), linhas: html, selo: s, nota: 'Resolução Normativa ANEEL 1.000/2021, arts. 357, 359 e 360, e Lei 14.015/2020. Cada conta em atraso tem o seu próprio prazo.',
        msg: (cortou || (!passou && aviso === 'sim') ? 'URGENTE · ' : '') + 'Olá, equipe IVO. Usei a ferramenta de corte de energia no site.\n\nConta vencida em ' + dataCurta(venc) + '. Aviso de corte: ' + ({ sim: 'sim' + (dAviso ? ', em ' + dataCurta(dAviso) : ''), nao: 'não recebi', ns: 'não sei' })[aviso] + '.' + (cortou ? ' A energia foi cortada' + (dCorte ? ' em ' + dataCurta(dCorte) : '') + '.' : ' A energia ainda não foi cortada.') + (form.recuperacao.checked ? ' A dívida é de recuperação de consumo.' : '') + (problemas.length ? '\nPontos apontados pela ferramenta: ' + problemas.join('; ') + '.' : '') + '\n\nGostaria de conversar sobre o caso.',
      });
    });
  }

  // ------------------------------------------------ restituição em dobro --
  function restituicao(form) {
    var caixa = form.querySelector('[data-linhas]'), cont = 0;
    function novaLinha() {
      cont++;
      var div = document.createElement('div');
      div.className = 'campos campos--2';
      div.style.marginTop = '0';
      div.innerHTML = '<div class="campo"><label for="rd-d' + cont + '">Data do pagamento ' + cont + '</label><input id="rd-d' + cont + '" type="date" data-d></div>' +
        '<div class="campo"><label for="rd-v' + cont + '">Valor pago (R$)</label><input id="rd-v' + cont + '" inputmode="decimal" autocomplete="off" placeholder="Ex.: 89,90" data-v></div>';
      if (caixa.children.length) { // a primeira linha não sai; as demais ganham "Remover"
        var rm = document.createElement('button');
        rm.type = 'button'; rm.className = 'remover-linha'; rm.textContent = 'Remover esta cobrança';
        rm.addEventListener('click', function () {
          div.remove();
          caixa.querySelectorAll('.campos').forEach(function (l, k) { var lb = l.querySelector('label'); if (lb) lb.textContent = 'Data do pagamento ' + (k + 1); });
          var ult = caixa.querySelectorAll('[data-v]'); if (ult.length) ult[ult.length - 1].focus();
        });
        div.appendChild(rm);
      }
      caixa.appendChild(div);
      return div;
    }
    novaLinha(); // abre com uma linha; as demais só com "Adicionar cobrança"
    form.querySelector('[data-mais]').addEventListener('click', function () { var d = novaLinha(); d.querySelector('input').focus(); });
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var total = 0, qtd = 0, lista = [], hoje = hojeUTC(), dataRuim = null;
      function marcar(el, ruim) { el.closest('.campo').classList.toggle('campo--erro', ruim); el.setAttribute('aria-invalid', ruim ? 'true' : 'false'); avisar(el, ruim); }
      caixa.querySelectorAll('.campos').forEach(function (l) {
        var elD = l.querySelector('[data-d]'), elV = l.querySelector('[data-v]'), dv = elD.value, v = num(elV.value);
        marcar(elD, false); marcar(elV, false); // limpa o vermelho de uma tentativa anterior
        if (!(v > 0)) return;
        var d = dv ? lerData(dv) : null;
        if (dv && (!d || d > hoje)) { marcar(elD, true); if (!dataRuim) dataRuim = elD; return; } // pagamento com data futura ou impossível
        qtd++;
        lista.push((dv ? dv.split('-').reverse().join('/') : 'sem data') + ': ' + moeda.format(v));
        total += v;
      });
      if (dataRuim) { esconderResultado(form); dataRuim.focus(); return; }
      if (!qtd) { var f = caixa.querySelector('[data-v]'); if (f) { marcar(f, true); f.focus(); } esconderResultado(form); return; }
      var html = linha('Cobranças lançadas', String(qtd)) + linha('Referência em dobro (art. 42 do CDC)', moeda.format(total * 2));
      publicar(form, {
        numero: moeda.format(total), linhas: html,
        nota: 'Referência aritmética do art. 42, parágrafo único, do CDC, sem correção monetária e juros. ' + NOTA_DOBRO,
        msg: 'Olá, equipe IVO. Usei a ferramenta de cobranças indevidas no site.\n\nContesto ' + qtd + ' cobrança(s) já paga(s), somando ' + moeda.format(total) + ':\n' + lista.join('\n') + '\n\nGostaria de conversar sobre o caso.',
      });
    });
  }

  // ------------------------------------------------- baixa da negativação --
  function baixa(form) {
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var d = lerData(form.data.value), h = hojeUTC();
      if (!validar(form, [['data', !!d && d <= h]])) return;
      var lim = somarUteis(d, 5), passou = h > lim, n = dias(lim, h);
      publicar(form, {
        numero: dataLonga(lim), linhas: linha('Pagamento feito em', dataCurta(d)) + linha('Prazo do credor', '5 dias úteis'),
        selo: passou
          ? selo('atencao', 'O prazo terminou há ' + plural(n, 'dia', 'dias')) + nota('Se o nome continua no cadastro, consulte o CPF no Serasa, no SPC e na Boa Vista e salve a consulta com a data.')
          : selo('ok', 'Ainda dentro do prazo'),
        msg: 'Olá, equipe IVO. Usei a ferramenta de prazo da baixa no site.\n\nPaguei a dívida em ' + dataCurta(d) + '. O prazo de 5 dias úteis (Súmula 548 do STJ) ' + (passou ? 'terminou' : 'termina') + ' em ' + dataCurta(lim) + '.' + (passou ? ' Meu nome continua negativado.' : '') + '\n\nGostaria de conversar sobre o caso.',
      });
    });
  }

  // --------------------------------------------- prazo máximo da negativação --
  function dividaAntiga(form) {
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var d = lerData(form.data.value), h = hojeUTC(), neg = marcado(form, 'negativado');
      if (!validar(form, [['data', !!d && d <= h]])) return;
      var lim = maisMeses(d, 60), passou = h > lim, s;
      var html = linha('Vencimento da dívida', dataCurta(d)) + linha('Prazo máximo do registro', '5 anos') + (passou ? linha('Tempo além do prazo', plural(dias(lim, h), 'dia', 'dias')) : linha('Tempo até o fim do prazo', plural(dias(h, lim), 'dia', 'dias')));
      if (passou) s = neg === 'nao' ? selo('ok', 'O prazo de cinco anos já terminou') : selo('atencao', 'O prazo de cinco anos já terminou') + nota('Se o nome ainda aparece negativado por essa dívida, salve a consulta ao CPF com a data e peça a exclusão ao cadastro (Serasa, SPC ou Boa Vista) e ao credor, por canal que gere protocolo.');
      else s = selo('neutro', 'O prazo de cinco anos ainda não terminou');
      publicar(form, {
        numero: dataLonga(lim), linhas: html, selo: s,
        msg: 'Olá, equipe IVO. Usei a ferramenta de prazo máximo da negativação no site.\n\nDívida vencida em ' + dataCurta(d) + '. O prazo de cinco anos do registro ' + (passou ? 'terminou' : 'termina') + ' em ' + dataCurta(lim) + '. Nome negativado hoje por essa dívida: ' + ({ sim: 'sim', nao: 'não', ns: 'não sei' })[neg] + '.\n\nGostaria de conversar sobre o caso.',
      });
    });
  }

  // ========================================================== IMOBILIÁRIO ==
  // ------------------------------------------------- entrega do imóvel --
  function imovel(form) {
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var d = lerData(form.data.value), pago = num(form.pago.value), tol = marcado(form, 'tol');
      if (!validar(form, [['data', !!d]])) return;
      var lim = tol !== 'nao' ? maisDias(d, 180) : new Date(d);
      var h = hojeUTC(), atraso = dias(lim, h);
      var meses = 0;
      if (atraso > 0) { while (maisMeses(lim, meses + 1) <= h) meses++; }
      var html = linha('Data prevista no contrato', dataCurta(d)) + linha('Tolerância considerada', tol === 'nao' ? 'nenhuma' : '180 dias corridos');
      var s;
      if (atraso > 0) {
        html += linha('Dias de atraso após o limite', String(atraso)) + linha('Meses completos de atraso', String(meses));
        if (pago > 0) html += linha('Referência do art. 43-A, § 2º (1% do valor pago por mês)', moeda.format(pago * 0.01 * meses));
        s = selo('atencao', 'Prazo de entrega ultrapassado') + nota('Quem prefere desfazer o contrato por causa do atraso tem direito, pela lei, à devolução integral do que pagou. Veja a ferramenta <a href="/ferramentas/distrato-do-imovel/">Distrato do imóvel na planta</a>.');
      } else {
        html += linha('Dias até o limite', String(-atraso));
        s = selo('ok', 'Ainda dentro do prazo');
      }
      if (tol === 'ns') s += nota('Como a tolerância não foi informada, a conta considera os 180 dias, que é o cenário menos favorável ao comprador. Sem previsão clara no contrato, não há tolerância e o atraso conta desde a data prevista.');
      publicar(form, {
        numero: dataLonga(lim), linhas: html, selo: s,
        msg: 'Olá, equipe IVO. Usei a ferramenta de prazo de entrega do imóvel no site.\n\nEntrega prevista: ' + dataCurta(d) + '. Tolerância de 180 dias no contrato: ' + ({ sim: 'sim', nao: 'não', ns: 'não sei' })[tol] + '. Data limite: ' + dataCurta(lim) + '.' + (atraso > 0 ? ' Atraso de ' + atraso + ' dias até hoje.' : '') + (pago > 0 ? ' Já paguei ' + moeda.format(pago) + '.' : '') + '\n\nGostaria de conversar sobre o contrato.',
      });
    });
  }

  // ------------------------------------------------ distrato do imóvel --
  function distrato(form) {
    var caixaAf = form.querySelector('[data-afetacao]');
    function sincAfetacao() { caixaAf.hidden = marcado(form, 'motivo') === 'atraso'; }
    form.addEventListener('change', function (e) { if (e.target.name === 'motivo') sincAfetacao(); });
    aoAbrir(sincAfetacao);
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var P = num(form.pago.value), C = num(form.corretagem.value) || 0, d = form.data.value, motivo = marcado(form, 'motivo'), af = marcado(form, 'afetacao');
      var dAss = lerData(d);
      // A corretagem é opcional: só é conferida quando o total pago já foi informado.
      if (!validar(form, [['pago', P > 0], ['corretagem', !(P > 0) || (C >= 0 && C < P)], ['data', !!dAss && dAss <= hojeUTC()]])) return;
      var html = linha('Total pago', moeda.format(P)), s = '', txt = '', rot = 'Mínimo que a lei manda devolver', valor, resumo;
      var leiNova = d >= '2018-12-28';
      if (motivo === 'atraso') {
        rot = 'Devolução prevista em lei';
        valor = moeda.format(P);
        html += linha('Retenção permitida', 'nenhuma') + linha('Prazo para devolver', 'até 60 dias corridos');
        s = selo('ok', 'Atraso da construtora: devolução integral');
        txt = 'Lei 4.591/1964, art. 43-A, § 1º: passado o prazo de entrega com a tolerância, o comprador pode desfazer o contrato e receber tudo o que pagou, corrigido, com a multa prevista no contrato, em até 60 dias. Confira o atraso na ferramenta Prazo de entrega do imóvel na planta.';
        resumo = 'Quero desfazer o contrato por atraso na entrega. Paguei ' + moeda.format(P) + '.';
      } else if (!leiNova) {
        valor = moeda.format(P * 0.75) + ' a ' + moeda.format(P * 0.9);
        rot = 'Faixa de devolução que o STJ costuma admitir';
        html += linha('Contrato assinado em', mesBR(d)) + linha('Retenção que o STJ costuma admitir', '10% a 25% do valor pago');
        s = selo('neutro', 'Contrato anterior à Lei 13.786/2018');
        txt = 'A Lei 13.786/2018 vale para contratos assinados a partir de 28/12/2018. Para contratos anteriores, a retenção é fixada pelo Judiciário, em geral entre 10% e 25% do valor pago, e a devolução deve ser imediata (Súmula 543 do STJ).';
        resumo = 'Quero desistir do imóvel. Contrato de ' + mesBR(d) + ' (antes da Lei 13.786/2018). Paguei ' + moeda.format(P) + '.';
      } else {
        var cenarios = af === 'sim' ? [50] : af === 'nao' ? [25] : [25, 50];
        if (C) html += linha('Corretagem (pode ser descontada)', moeda.format(C));
        cenarios.forEach(function (c) {
          html += linha('Multa máxima de ' + c + '%' + (c === 50 ? ' (com patrimônio de afetação)' : ' (sem patrimônio de afetação)'), moeda.format(P * c / 100)) +
            linha('Mínimo a devolver nesse cenário', moeda.format(Math.max(0, P - C - P * c / 100)));
        });
        var piorCaso = Math.max(0, P - C - P * Math.max.apply(null, cenarios) / 100);
        valor = moeda.format(piorCaso);
        if (cenarios.length > 1) rot = 'Mínimo a devolver no cenário menos favorável';
        html += linha('Prazo para devolver', af === 'sim' ? 'até 30 dias após o habite-se' : af === 'nao' ? '180 dias após o distrato' : '30 dias após o habite-se (com afetação) ou 180 dias após o distrato (sem)');
        s = selo('neutro', 'Esses percentuais são o máximo que a lei permite');
        txt = 'Lei 4.591/1964, art. 67-A (incluído pela Lei 13.786/2018). O contrato pode prever retenção menor, e o Judiciário pode reduzir a multa conforme o caso. Se você já morou no imóvel, a construtora pode cobrar também taxa de fruição, impostos e condomínio do período. Compra feita em estande de vendas ou fora da sede da construtora pode ser desfeita em sete dias, com devolução de tudo.';
        resumo = 'Quero desistir do imóvel. Contrato de ' + mesBR(d) + '. Paguei ' + moeda.format(P) + (C ? ', sendo ' + moeda.format(C) + ' de corretagem' : '') + '. Patrimônio de afetação: ' + ({ sim: 'sim', nao: 'não', ns: 'não sei' })[af] + '.';
      }
      publicar(form, { rotulo: rot, numero: valor, linhas: html, selo: s, nota: txt, msg: 'Olá, equipe IVO. Usei a calculadora de distrato do imóvel no site.\n\n' + resumo + '\n\nGostaria de conversar sobre o contrato.' });
    });
  }

  // ================================================================ GERAL ==
  // -------------------------------------------------- organize seu caso --
  // Entrevista que muda conforme as respostas. O roteiro (áreas, situações, perguntas
  // e o que cada resposta acrescenta ao resumo) vem de fonte/roteiro.mjs, entregue em
  // js/roteiro.js como window.IVO_ROTEIRO. Uma pergunta só aparece quando as respostas
  // anteriores a tornam pertinente (campo "se" do roteiro).
  function diagnostico(form) {
    var R = window.IVO_ROTEIRO || { leigo: {}, geral: [], areas: {} };
    var TELAS = ['area', 'situacao', 'pergunta', 'docs', 'contato', 'fim'];
    var e = { area: null, sit: null, resp: {}, docs: [] }; // sit: situação escolhida; null em "Outra situação"
    var pilha = [], atual = null, abrindo = true;          // telas já vistas, para o "Voltar"
    var barra = form.querySelector('.diag-progresso span'), status = form.querySelector('[data-diag-status]'), eco = form.querySelector('[data-eco]');
    var h = function (t) { return String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };
    var li = function (a) { return a.map(function (x) { return '<li>' + h(x) + '</li>'; }).join(''); };
    function passo(n) { return form.querySelector('[data-passo="' + n + '"]'); }
    function unicos(a) { return a.filter(function (x, i) { return x && a.indexOf(x) === i; }); }
    function juntar(a) { return a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' e ' + a[a.length - 1]; }
    function lista() { return e.sit ? e.sit.pergs : R.geral; }
    function condicoes(P) { return !P.se ? [] : typeof P.se[0] === 'string' ? [P.se] : P.se; }
    // Cabe quando todas as condições batem com o que já foi respondido.
    function cabe(P, tolerante) {
      return condicoes(P).every(function (c) {
        var v = e.resp[c[0]];
        if (v == null) return !!tolerante;
        return (Array.isArray(v) ? v : [v]).some(function (x) { return c.indexOf(x, 1) > 0; });
      });
    }
    function proxima(i) { var L = lista(); for (var k = i + 1; k < L.length; k++) if (cabe(L[k])) return k; return -1; }
    function escolhidas(P) {
      var v = e.resp[P.id]; if (v == null) return [];
      v = Array.isArray(v) ? v : [v];
      return P.ops.filter(function (o) { return v.indexOf(o.v) > -1; });
    }
    // Perguntas respondidas que continuam pertinentes, na ordem do roteiro.
    function respondidas() {
      return lista().filter(function (P) { return e.resp[P.id] != null && cabe(P); }).map(function (P) { return { P: P, ops: escolhidas(P) }; });
    }
    function docsDoCaso() {
      if (!e.sit) return (IVO.documentos || {})[e.area] || [];
      var d = e.sit.docs.slice();
      respondidas().forEach(function (x) { x.ops.forEach(function (o) { if (o.docs) d = d.concat(o.docs); }); });
      return unicos(d);
    }

    // ------------------------------------------------------------- telas --
    function mostrar(tela, voltando) {
      if (atual && !voltando) pilha.push(atual);
      atual = tela;
      TELAS.forEach(function (n) { passo(n).hidden = n !== tela.t; });
      if (tela.t === 'pergunta') pintarPergunta(tela.i);
      if (tela.t === 'docs') pintarDocs();
      if (tela.t === 'contato') pintarContato();
      pintarEco(); progresso();
      var q = passo(tela.t).querySelector('.diag-pergunta');
      if (abrindo) return;
      if (q) q.focus({ preventScroll: true });
      var topo = form.getBoundingClientRect().top;
      if (topo < 0 || topo > window.innerHeight * 0.6) form.scrollIntoView({ block: 'start' });
    }
    function progresso() {
      var L = lista(), faltam = 0, k;
      if (atual.t === 'area') faltam = 8;
      else if (atual.t === 'situacao') faltam = 7;
      else if (atual.t === 'pergunta') { faltam = 3; for (k = atual.i + 1; k < L.length; k++) if (cabe(L[k], true)) faltam++; }
      else if (atual.t === 'docs') faltam = 2;
      else if (atual.t === 'contato') faltam = 1;
      var feitos = pilha.length, total = feitos + faltam;
      barra.style.setProperty('--f', (total ? feitos / total : 1).toFixed(3));
      status.textContent = atual.t === 'fim' ? 'Resumo pronto' : 'Passo ' + (feitos + 1) + ' de cerca de ' + total;
    }
    // Linha que liga a tela atual à resposta anterior e, quando há, ao que ela significa.
    function pintarEco() {
      var t = atual.t, html = '';
      if (t === 'situacao') html = '<span class="diag-eco__rot">Assunto</span><b>' + h(R.leigo[e.area] || (IVO.areas || {})[e.area] || '') + '</b>';
      else if (t === 'pergunta' || t === 'docs') {
        var feitas = respondidas();
        if (t === 'pergunta') { var L = lista(); feitas = feitas.filter(function (x) { return L.indexOf(x.P) < atual.i; }); }
        var ult = feitas[feitas.length - 1];
        if (!ult) html = '<span class="diag-eco__rot">Situação</span><b>' + h(e.sit ? e.sit.rot : 'Outra situação') + '</b>';
        else {
          var rots = ult.ops.map(function (o) { return o.rot; }), notas = unicos(ult.ops.map(function (o) { return o.al || o.info; }));
          html = '<span class="diag-eco__rot">Sua resposta</span><b>' + h(rots.length ? juntar(rots) : 'Nenhuma das opções') + '</b>' +
            (notas.length ? '<span class="diag-eco__nota">' + h(notas[0]) + '</span>' : '');
        }
      }
      eco.innerHTML = html; eco.hidden = !html;
    }
    function pintarPergunta(i) {
      var P = lista()[i], box = passo('pergunta'), v = e.resp[P.id];
      box.querySelector('[data-q]').textContent = P.q;
      var aj = box.querySelector('[data-aj]'); aj.textContent = P.aj || ''; aj.hidden = !P.aj;
      var ops = box.querySelector('[data-ops]'), multi = box.querySelector('[data-multi]'), acoes = box.querySelector('[data-multi-acoes]');
      ops.hidden = !!P.multi; multi.hidden = acoes.hidden = !P.multi;
      if (P.multi) {
        ops.innerHTML = '';
        multi.innerHTML = P.ops.map(function (o) { return '<label class="opcao"><input type="checkbox" name="multi" value="' + h(o.v) + '"' + (Array.isArray(v) && v.indexOf(o.v) > -1 ? ' checked' : '') + '><span>' + h(o.rot) + '</span></label>'; }).join('');
      } else {
        multi.innerHTML = '';
        ops.innerHTML = P.ops.map(function (o) { return '<button type="button" data-valor="' + h(o.v) + '"' + (v === o.v ? ' class="is-escolhida"' : '') + '>' + h(o.rot) + '</button>'; }).join('');
      }
    }
    function pintarDocs() {
      var docs = docsDoCaso();
      form.querySelector('[data-docs]').innerHTML = docs.map(function (d) { return '<label class="opcao"><input type="checkbox" name="doc" value="' + h(d) + '"' + (e.docs.indexOf(d) > -1 ? ' checked' : '') + '><span>' + h(d) + '</span></label>'; }).join('');
    }
    function pintarContato() {
      form.querySelector('[data-rot-relato]').textContent = e.sit ? 'Quer acrescentar algum detalhe? (opcional)' : 'Conte em poucas linhas o que aconteceu';
    }
    function montarSituacoes() {
      var A = R.areas[e.area] || { sits: [] };
      form.querySelector('[data-situacoes]').innerHTML = A.sits.map(function (s) { return '<button type="button" data-valor="' + h(s.id) + '">' + h(s.rot) + '</button>'; }).join('') + '<button type="button" data-valor="_outra">Outra situação</button>';
    }

    // ------------------------------------------------------------ passos --
    function escolherArea(slug) { e.area = slug; e.sit = null; e.resp = {}; e.docs = []; montarSituacoes(); mostrar({ t: 'situacao' }); }
    function escolherSituacao(id) {
      var A = R.areas[e.area] || { sits: [] };
      e.sit = null; A.sits.forEach(function (s) { if (s.id === id) e.sit = s; });
      e.resp = {}; e.docs = [];
      var n = proxima(-1);
      mostrar(n >= 0 ? { t: 'pergunta', i: n } : { t: 'docs' });
    }
    function responder(i, v) {
      var L = lista();
      for (var k = i + 1; k < L.length; k++) delete e.resp[L[k].id]; // o que vem depois pode ter deixado de caber
      e.resp[L[i].id] = v;
      var n = proxima(i);
      mostrar(n >= 0 ? { t: 'pergunta', i: n } : { t: 'docs' });
    }
    function guardarDocs() { e.docs = Array.prototype.map.call(form.querySelectorAll('[name="doc"]:checked'), function (c) { return c.value; }); }

    // ------------------------------------------------------------ resumo --
    function finalizar() {
      if (form.site.value) return; // robô
      var relato = form.relato.value.trim(), caixaRelato = form.relato.closest('.campo');
      var faltaRelato = !e.sit && relato.length < 10;
      caixaRelato.classList.toggle('campo--erro', faltaRelato);
      var m = caixaRelato.querySelector('.campo__erro');
      if (faltaRelato) {
        if (!m) { m = document.createElement('span'); m.className = 'campo__erro'; caixaRelato.appendChild(m); }
        m.textContent = 'Escreva em poucas palavras o que aconteceu, para o resumo fazer sentido.';
        form.relato.focus(); return;
      } else if (m) m.remove();
      if (!form.aceite.checked) { form.aceite.focus(); form.aceite.closest('.check').style.color = '#9A3B2E'; return; }

      var nomeArea = (IVO.areas || {})[e.area] || e.area, A = R.areas[e.area] || { examina: [] };
      var titulo = e.sit ? e.sit.rot : 'Outra situação';
      var feitas = respondidas(), ops = [];
      feitas.forEach(function (x) { ops = ops.concat(x.ops); });
      var frases = feitas.map(function (x) {
        if (x.P.multi) { var fr = x.ops.map(function (o) { return o.fr; }).filter(Boolean); return fr.length ? x.P.frm.replace('{lista}', juntar(fr)) : ''; }
        return x.ops[0] ? x.ops[0].fr : '';
      }).filter(Boolean);
      var abre = e.sit ? e.sit.frase : 'o assunto é de ' + nomeArea + ' e não está entre as situações mais comuns da lista';
      var narrativa = 'Pelo que você contou, ' + abre + '. ' + frases.join(' ');
      var urg = ops.some(function (o) { return o.urg; });
      var atencao = unicos(ops.map(function (o) { return o.al; }));
      var infos = unicos([e.sit && e.sit.info].concat(ops.map(function (o) { return o.info; })));
      var ferrs = unicos(ops.map(function (o) { return o.ferr; }).concat([e.sit && e.sit.ferr])).filter(function (s) { return (IVO.ferrs || {})[s]; }).slice(0, 2);
      var examina = (e.sit && e.sit.ex) || A.examina || [];
      var todos = docsDoCaso(), tem = e.docs.filter(function (d) { return todos.indexOf(d) > -1; }), falta = todos.filter(function (d) { return tem.indexOf(d) < 0; });
      var bloco = function (tit, miolo, cls) { return '<div class="diag-resumo__bloco' + (cls ? ' ' + cls : '') + '"><h4>' + tit + '</h4>' + miolo + '</div>'; };

      sai(form, 'resumo').innerHTML =
        '<p class="rotulo">Resumo da sua situação · ' + h(nomeArea) + '</p>' +
        '<h3 class="diag-resumo__titulo">' + h(titulo) + '</h3>' +
        '<p class="diag-resumo__texto">' + h(narrativa.trim()) + '</p>' +
        (relato ? '<p class="diag-resumo__relato">Nas suas palavras: “' + h(relato) + '”</p>' : '') +
        (urg ? '<p class="diag-resumo__urg">Há prazo curto ou urgência no que você relatou. O resumo que segue para o escritório já vai marcado como urgente.</p>' : '') +
        '<a class="botao diag-resumo__enviar" href="#" data-enviar rel="noopener">Enviar este resumo pelo WhatsApp</a>' +
        (atencao.length ? bloco('Pontos de atenção no seu caso', '<ul>' + li(atencao) + '</ul>', 'diag-resumo__atencao') : '') +
        (infos.length ? bloco('O que a lei prevê, em termos gerais', infos.map(function (t) { return '<p>' + h(t) + '</p>'; }).join('')) : '') +
        (ferrs.length ? bloco(ferrs.length > 1 ? 'Ferramentas do site para o seu caso' : 'Ferramenta do site para o seu caso', '<div class="diag-resumo__ferr">' + ferrs.map(function (s) { var f = IVO.ferrs[s]; return '<a href="/ferramentas/' + s + '/" target="_blank" rel="noopener"><b>' + h(f.nome) + '</b><span>' + h(f.curta) + '</span></a>'; }).join('') + '</div>') : '') +
        (examina.length ? bloco('O que o advogado examina em situações assim', '<ul>' + li(examina) + '</ul>') : '') +
        bloco('Documentos', '<div class="diag-resumo__docs"><div><p class="rotulo">Você já tem</p><ul>' + li(tem.length ? tem : ['Nenhum por enquanto']) + '</ul></div><div><p class="rotulo">Vale reunir</p><ul>' + li(falta.length ? falta : ['Nada a acrescentar por ora']) + '</ul></div></div>');

      var periodo = marcado(form, 'periodo');
      var txt = (urg ? 'URGENTE · ' : '') + 'Resumo organizado pelo site da IVO Advocacia\n\n' +
        'Área: ' + nomeArea + '\nSituação: ' + titulo + '\n' +
        feitas.map(function (x) { return '\n- ' + x.P.q + ' ' + (x.ops.length ? juntar(x.ops.map(function (o) { return o.rot; })) : 'Nenhuma das opções'); }).join('') +
        '\n\nDocumentos que já tenho: ' + (tem.length ? tem.join('; ') : 'ainda nenhum') +
        (form.nome.value.trim() ? '\nNome: ' + form.nome.value.trim() : '') + (form.cidade.value.trim() ? '\nCidade: ' + form.cidade.value.trim() : '') +
        (periodo && periodo !== 'Qualquer horário' ? '\nMelhor período para retorno: ' + periodo : '') +
        (relato ? '\n\nRelato: ' + relato : '');
      prepararEnvio(form, txt);
      mostrar({ t: 'fim' });
      evento('ferramenta_resultado', { ferramenta: 'organize-seu-caso', area: e.area, caso: e.sit ? e.sit.id : 'outra', urgente: urg });
    }

    // ----------------------------------------------------------- eventos --
    form.addEventListener('click', function (ev) {
      var b = ev.target.closest('.diag-escolhas button[data-valor]');
      if (b) {
        var v = b.getAttribute('data-valor');
        if (atual.t === 'area') escolherArea(v);
        else if (atual.t === 'situacao') escolherSituacao(v);
        else if (atual.t === 'pergunta') responder(atual.i, v);
        return;
      }
      if (ev.target.closest('[data-seguir-multi]')) return responder(atual.i, Array.prototype.map.call(form.querySelectorAll('[name="multi"]:checked'), function (c) { return c.value; }));
      if (ev.target.closest('[data-seguir]')) { guardarDocs(); return mostrar({ t: 'contato' }); }
      if (ev.target.closest('[data-voltar]')) { if (atual.t === 'docs') guardarDocs(); var ant = pilha.pop(); if (ant) mostrar(ant, true); return; }
      if (ev.target.closest('[data-recomecar]')) { e = { area: null, sit: null, resp: {}, docs: [] }; pilha = []; atual = null; form.reset(); form.aceite.closest('.check').style.color = ''; mostrar({ t: 'area' }); return; }
      if (ev.target.closest('[data-finalizar]')) finalizar();
    });
    form.addEventListener('submit', function (ev) { ev.preventDefault(); });
    form.addEventListener('change', function (ev) { if (ev.target.name === 'aceite' && ev.target.checked) ev.target.closest('.check').style.color = ''; });

    // Página de área ou anúncio pode abrir com a área, ou a área e a situação, já escolhidas:
    // ?area=direito-a-saude   ou   ?area=direito-a-saude&caso=negativa
    var qs = new URLSearchParams(location.search), preArea = qs.get('area'), preCaso = qs.get('caso');
    mostrar({ t: 'area' });
    if (preArea && R.areas[preArea]) {
      escolherArea(preArea);
      if (preCaso && R.areas[preArea].sits.some(function (s) { return s.id === preCaso; })) escolherSituacao(preCaso);
    }
    abrindo = false;
  }

  // ============================================================= TRABALHO ==
  function anosCompletos(a, b) { var n = b.getUTCFullYear() - a.getUTCFullYear(); if (b.getUTCMonth() < a.getUTCMonth() || (b.getUTCMonth() === a.getUTCMonth() && b.getUTCDate() < a.getUTCDate())) n--; return Math.max(0, n); }
  function tempoDeCasa(a, b) {
    var m = (b.getUTCFullYear() - a.getUTCFullYear()) * 12 + (b.getUTCMonth() - a.getUTCMonth()) - (b.getUTCDate() < a.getUTCDate() ? 1 : 0); if (m < 0) m = 0;
    var anos = Math.floor(m / 12), meses = m % 12, p = [];
    if (anos) p.push(plural(anos, 'ano', 'anos')); if (meses || !anos) p.push(plural(meses, 'mês', 'meses'));
    return p.join(' e ');
  }
  // Aviso prévio proporcional: 30 dias, mais 3 por ano completo de casa, até 90 (Lei 12.506/2011).
  function diasAviso(adm, saida) { return 30 + 3 * Math.min(20, anosCompletos(adm, saida)); }
  // Rescisão: pagamento em até 10 dias do término do contrato (CLT, art. 477, § 6º); vencendo em dia não útil, vale o seguinte.
  function limiteRescisao(fim) { var x = maisDias(fim, 10); while (!util(x)) x = maisDias(x, 1); return x; }

  // ------------------------------------------------- verbas da rescisão --
  function rescisao(form) {
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var adm = lerData(form.admissao.value), fim = lerData(form.saida.value), h = hojeUTC(), motivo = marcado(form, 'motivo');
      if (!validar(form, [['admissao', !!adm && adm <= h], ['saida', !!fim && !!adm && fim >= adm && fim <= maisDias(h, 120)]])) return;
      var m = motivo === 'ns' ? 'sem' : motivo, av = diasAviso(adm, fim), lim = limiteRescisao(fim);
      var S = 'Sim', N = 'Não', SH = 'Sim, se houver';
      var tab = {
        sem: ['Sim: ' + av + ' dias, trabalhado ou indenizado', S, SH, S, S, 'Sim: 40% dos depósitos', 'Sim, se cumpridos os requisitos de tempo de trabalho'],
        pedido: ['Cabe ao empregado cumprir 30 dias; se não cumprir, o valor pode ser descontado', S, SH, S, N, N, N],
        justa: [N, N, SH, N, N, N, N],
        acordo: ['Pela metade, se indenizado', S, SH, S, 'Sim: até 80% do saldo', 'Sim: 20% dos depósitos', N],
      }[m];
      var nomes = ['Aviso prévio', '13º salário proporcional', 'Férias vencidas, com um terço', 'Férias proporcionais, com um terço', 'Saque do FGTS', 'Multa sobre o FGTS', 'Seguro-desemprego'];
      var rotulos = { sem: 'Dispensa sem justa causa', pedido: 'Pedido de demissão', justa: 'Dispensa por justa causa', acordo: 'Acordo entre empregado e empresa (CLT, art. 484-A)' };
      var html = linha('Tempo de casa', tempoDeCasa(adm, fim)) + linha('Saldo de salário (dias trabalhados no mês)', S);
      nomes.forEach(function (n, i) { html += linha(n, tab[i]); });
      var s = selo('neutro', rotulos[m]);
      if (motivo === 'ns') s += nota('Como o tipo de desligamento não foi informado, a lista é a da dispensa sem justa causa, a mais comum. O motivo consta do termo de rescisão.');
      s += nota('O pagamento e a entrega dos documentos devem ocorrer em até dez dias contados do término do contrato (CLT, art. 477, § 6º). O aviso prévio, mesmo indenizado, conta como tempo de serviço.');
      publicar(form, {
        numero: dataLonga(lim), linhas: html, selo: s,
        msg: 'Olá, equipe IVO. Usei a ferramenta da rescisão no site.\n\n' + rotulos[m] + (motivo === 'ns' ? ' (não sei ao certo o tipo)' : '') + '. Admissão em ' + dataCurta(adm) + ', desligamento em ' + dataCurta(fim) + ' (' + tempoDeCasa(adm, fim) + ').' + (m === 'sem' ? ' Aviso prévio proporcional: ' + av + ' dias.' : '') + ' Prazo para o pagamento: até ' + dataCurta(lim) + '.\n\nGostaria de conversar sobre o caso.',
      });
    });
  }

  // ------------------------------------------------- atraso da rescisão --
  function atrasoRescisao(form) {
    var caixa = form.querySelector('[data-pagamento]');
    function sinc() { if (caixa) caixa.hidden = marcado(form, 'pago') !== 'sim'; }
    form.addEventListener('change', function (e) { if (e.target.name === 'pago') sinc(); });
    aoAbrir(sinc);
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var fim = lerData(form.fim.value), h = hojeUTC(), pago = marcado(form, 'pago') === 'sim', dp = pago ? lerData(form.pagamento.value) : null, sal = num(form.salario.value);
      if (!validar(form, [['fim', !!fim && fim <= h], ['pagamento', !pago || (!!dp && dp <= h)]])) return;
      var lim = limiteRescisao(fim), ref = pago ? dp : h, atraso = ref > lim ? dias(lim, ref) : 0;
      var html = linha('Término do contrato', dataCurta(fim)) + linha('Prazo da CLT', '10 dias') + (pago ? linha('Pagamento em', dataCurta(dp)) : ''), s;
      if (atraso) {
        html += linha(pago ? 'Dias de atraso no pagamento' : 'Dias corridos além do prazo', String(atraso)) + linha('Multa prevista na CLT (art. 477, § 8º)', sal > 0 ? moeda.format(sal) + ' (um salário)' : 'um salário');
        s = selo('atencao', pago ? 'Pagamento feito depois do prazo' : 'Prazo de pagamento ultrapassado');
      } else if (pago) s = selo('ok', 'Pagamento feito dentro do prazo');
      else { html += linha('Dias até o limite', String(dias(h, lim))); s = selo('ok', 'Ainda dentro do prazo'); }
      s += nota('A multa não é devida quando o atraso foi causado pelo próprio trabalhador. O prazo vale também para a entrega dos documentos da rescisão.');
      publicar(form, {
        numero: dataLonga(lim), linhas: html, selo: s,
        msg: 'Olá, equipe IVO. Usei a ferramenta do prazo da rescisão no site.\n\nMeu contrato terminou em ' + dataCurta(fim) + '. O prazo de dez dias (CLT, art. 477) ' + (h > lim ? 'terminou' : 'termina') + ' em ' + dataCurta(lim) + '.' + (pago ? ' Recebi em ' + dataCurta(dp) + (atraso ? ', com ' + plural(atraso, 'dia', 'dias') + ' de atraso.' : ', dentro do prazo.') : ' Ainda não recebi.') + '\n\nGostaria de conversar sobre o caso.',
      });
    });
  }

  // --------------------------------------------------------- horas extras --
  function horasExtras(form) {
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var S = num(form.salario.value), H = num(form.horas.value), M = Math.round(num(form.meses.value)), j = marcado(form, 'jornada');
      if (!validar(form, [['salario', S > 0], ['horas', H > 0 && H <= 60], ['meses', M > 0 && M <= 600]])) return;
      var div = j === '40' ? 200 : 220, hora = S / div, he = hora * 1.5, porMes = H * 30 / 7, mes = he * porMes, Mc = Math.min(M, 60);
      var html = linha('Hora normal (salário dividido por ' + div + ')', moeda.format(hora)) + linha('Hora extra com 50%', moeda.format(he)) +
        linha('Horas extras por mês, em média', porMes.toLocaleString('pt-BR', { maximumFractionDigits: 1 })) + linha('Referência em ' + plural(Mc, 'mês', 'meses'), moeda.format(mes * Mc));
      var s = selo('neutro', 'Referência com o adicional mínimo de 50%');
      if (j === 'ns') s += nota('Como a jornada não foi informada, a conta usa a de 44 horas semanais (divisor 220), a mais comum. Na jornada de 40 horas, a hora vale mais.');
      if (M > 60) s += nota('Só é possível cobrar os últimos cinco anos (Constituição, art. 7º, XXIX): a referência considera 60 meses.');
      publicar(form, {
        numero: moeda.format(mes), linhas: html, selo: s,
        msg: 'Olá, equipe IVO. Usei a calculadora de horas extras no site.\n\nSalário de ' + moeda.format(S) + ', jornada ' + (j === 'ns' ? 'que não sei' : 'de ' + j + ' horas semanais') + '. Faço em média ' + String(H).replace('.', ',') + ' hora(s) extra(s) por semana, há ' + plural(M, 'mês', 'meses') + ', sem receber.\n\nGostaria de conversar sobre o caso.',
      });
    });
  }

  // ---------------------------------------------------- FGTS não depositado --
  function fgts(form) {
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var S = num(form.salario.value), M = Math.round(num(form.meses.value)), sit = marcado(form, 'situacao');
      if (!validar(form, [['salario', S > 0], ['meses', M > 0 && M <= 600]])) return;
      var Mc = Math.min(M, 60), dep = S * 0.08, total = dep * Mc;
      var html = linha('Depósito devido por mês (8%)', moeda.format(dep)) + linha('Meses sem depósito', String(M)) + (M > 60 ? linha('Meses considerados (cinco anos)', '60') : '');
      if (sit === 'sem') html += linha('Multa de 40% sobre esses depósitos', moeda.format(total * 0.4));
      var s = selo('neutro', 'Referência de 8% do salário por mês');
      if (sit === 'sem') s += nota('Na dispensa sem justa causa, a multa de 40% incide sobre todos os depósitos devidos durante o contrato, inclusive os que não foram feitos (Lei 8.036/1990, art. 18, § 1º).');
      if (sit === 'sim') s += nota('A falta de depósitos é descumprimento de obrigação do contrato e pode, conforme o caso, justificar a rescisão indireta (CLT, art. 483, "d"). A decisão de sair deve ser tomada com orientação de advogado.');
      publicar(form, {
        numero: moeda.format(total), linhas: html, selo: s,
        msg: 'Olá, equipe IVO. Usei a ferramenta do FGTS no site.\n\nSalário médio de ' + moeda.format(S) + '. O extrato mostra ' + plural(M, 'mês', 'meses') + ' sem depósito.' + ({ sim: ' Ainda trabalho na empresa.', sem: ' Fui dispensado sem justa causa.', outro: ' Já saí da empresa.' })[sit] + '\n\nGostaria de conversar sobre o caso.',
      });
    });
  }

  var mapa = {
    'reajuste-do-plano': reajuste, 'prazo-do-plano': prazoPlano, 'carencia-do-plano': carencia,
    'descontos-nao-autorizados': descontos, 'margem-consignavel': margem, 'juros-do-emprestimo': juros,
    'conta-de-luz': luz, 'corte-de-energia': corte, 'restituicao-em-dobro': restituicao, 'baixa-da-negativacao': baixa, 'divida-antiga': dividaAntiga,
    'entrega-do-imovel': imovel, 'distrato-do-imovel': distrato, 'organize-seu-caso': diagnostico,
    'verbas-da-rescisao': rescisao, 'atraso-da-rescisao': atrasoRescisao, 'horas-extras': horasExtras, 'fgts-nao-depositado': fgts,
  };
  document.querySelectorAll('[data-ferramenta]').forEach(function (f) { var fn = mapa[f.getAttribute('data-ferramenta')]; if (fn) fn(f); });
})();
