import { DAY_START, NIGHT_START, THEME_KEY } from './theme';

/**
 * 첫 화면 깜빡임 방지: React보다 먼저 <html data-theme>을 정하는 인라인 스크립트.
 * 규칙은 theme.ts와 같고, 상수도 theme.ts에서 가져와 두 곳이 어긋나지 않게 해요.
 * 사용자 데이터가 섞이지 않는 고정 문자열이라 layout에서 nonce와 함께 넣어요.
 */
export const THEME_INIT_SCRIPT = `(function(){try{var h=new Date().getHours(),t=h>=${DAY_START}&&h<${NIGHT_START}?'light':'dark';var o=JSON.parse(localStorage.getItem('${THEME_KEY}')||'null');if(o&&(o.theme==='light'||o.theme==='dark')&&new Date(o.until)>new Date())t=o.theme;document.documentElement.dataset.theme=t}catch(e){}})();`;
