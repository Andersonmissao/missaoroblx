(function () {
  "use strict";

  var navigator_atual = window.navigator;
  var user_agent = navigator_atual.userAgent || "";
  var plataforma = navigator_atual.userAgentData
    ? navigator_atual.userAgentData.platform || ""
    : navigator_atual.platform || "";
  var ios =
    /iPhone|iPad|iPod/i.test(user_agent) ||
    (/MacIntel/i.test(plataforma) && navigator_atual.maxTouchPoints > 1);
  var android = /Android/i.test(user_agent) || /Android/i.test(plataforma);

  document.documentElement.setAttribute(
    "data-device-os",
    ios ? "ios" : android ? "android" : "other"
  );
})();
