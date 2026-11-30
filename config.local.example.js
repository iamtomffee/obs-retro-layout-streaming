/*
 * =====================================================================
 *  config.local.example.js  ->  skopiruj ako  config.local.js  (vedla config.js)
 *
 *  config.local.js je v .gitignore, NIKDY sa necommitne. Sem patria tajne
 *  hodnoty (secrets). Relay ho nacita NAVRCH config.js (co je tu, prepise
 *  config.js), cita ho zakazdym znova, takze restart netreba.
 *  Overlay stranky (OBS) ho NEcitaju a relay ho do prehliadaca neposiela.
 *
 *  Terminal:  cp config.local.example.js config.local.js   a potom ho otvor v TextEdit.
 * =====================================================================
 */
Object.assign(window.PACK_CONFIG, {
  // Buy Me a Coffee: Signing secret z buymeacoffee.com (Integrations -> Webhooks -> tvoj webhook)
  'bmc.secret': '',

  // Kick developer appka (kick.com/settings/developer), navod v SETUP-SK.md kap. 6d
  'kick.clientId': '',
  'kick.clientSecret': ''
});
