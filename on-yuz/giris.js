/* Nöbetçi ilk sahne karesine kadar kapağın ortasında durur. Uçuş başlayınca
 * başlık kapağın ardından yükselir. Kamera inişe geçince arayüz sırayla görünür.
 * Az hareket tercihinde ve ?hareket=az ile açılış katmanları kurulmaz.
 */
(() => {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches ||
      new URLSearchParams(location.search).get('hareket') === 'az') return;

  const KUYRUK = 'M651.79 220.33 A514 514 0 0 0 235.86 476.5 A394.92 394.92 0 0 0 183 680 A323.47 323.47 0 0 0 235 851 A283.96 283.96 0 0 0 334 944 A165.3 165.3 0 0 0 406 965 A55.35 55.35 0 0 0 435.6 958.3 A92.66 92.66 0 0 0 460 939 A1155.97 1155.97 0 0 1 480.73 916.58 A205.14 205.14 0 0 0 500 893 L390.64 930.16 L355 912 A182.04 182.04 0 0 1 287 852 A258.05 258.05 0 0 1 253 780 A247.06 247.06 0 0 1 243 705 A355.75 355.75 0 0 1 306.69 509.29 A495.2 495.2 0 0 1 692.05 284.71 A52 52 0 0 0 651.79 220.33Z';
  const HALKALAR = [
    ['#F47F3E', 'M714.54 220.6 A514 514 0 0 0 687.34 219.54 A69 69 0 0 1 709.63 283.95 A495.2 495.2 0 0 1 748.34 284.5 A52 52 0 0 0 714.54 220.6Z'],
    ['#FCE6BF', 'M767.47 227.77 A195.87 195.87 0 0 0 750 224.22 A69 69 0 0 1 765.59 285.72 A495.2 495.2 0 0 1 793.33 288.96 A52 52 0 0 0 767.47 227.77Z'],
    ['#FCE6BF', 'M884.04 311.06 A195.87 195.87 0 0 0 804.17 240.99 A69 69 0 0 1 810.21 291.72 A495.2 495.2 0 0 1 884.04 311.06Z'],
  ];
  const GOVDE = 'M476.71 920.83 L453.5 964.49 A16 16 0 0 0 467.63 988 L699 988 A13.18 13.18 0 0 0 707.49 984.9 A9.88 9.88 0 0 0 711 977 A14.94 14.94 0 0 0 707.32 967.69 A125.64 125.64 0 0 0 700 960 A39.92 39.92 0 0 0 682 950 A112.62 112.62 0 0 0 664 947 A108.8 108.8 0 0 0 636.97 948.1 A633.4 633.4 0 0 1 610 952 A637.13 637.13 0 0 0 556 961 A142.71 142.71 0 0 0 577.52 945.77 A583.4 583.4 0 0 1 598 929 A215.63 215.63 0 0 0 631 897 A98.39 98.39 0 0 0 650 861 A122.34 122.34 0 0 0 654.5 834 A58.7 58.7 0 0 0 638 790 A66.76 66.76 0 0 0 603 771 A93.14 93.14 0 0 0 567 771 A122.27 122.27 0 0 0 549 776 A173.54 173.54 0 0 0 513 794 A570.64 570.64 0 0 0 494 807 A114.02 114.02 0 0 1 522 779 A169.37 169.37 0 0 1 540 768 A112.26 112.26 0 0 1 594 755 A103.77 103.77 0 0 1 622.99 759.55 A64.31 64.31 0 0 1 648 774 A66.04 66.04 0 0 1 669 822 A137.55 137.55 0 0 1 667 846 A191.3 191.3 0 0 1 687.5 831 A191.3 191.3 0 0 0 708 816 A99.75 99.75 0 0 1 713.04 812.04 A64.6 64.6 0 0 0 718 808 A19.82 19.82 0 0 0 722.76 801.53 A178.97 178.97 0 0 0 726 794 A208.66 208.66 0 0 1 758 740 A57.55 57.55 0 0 1 772.73 727.22 A166.21 166.21 0 0 0 789 716 A141.95 141.95 0 0 1 773.96 734.68 A87.33 87.33 0 0 0 760 754 A342.4 342.4 0 0 0 751.3 771.55 A95.46 95.46 0 0 0 745 790 A48.14 48.14 0 0 0 746.65 817.25 A10347.23 10347.23 0 0 0 756.4 844 A39851.88 39851.88 0 0 1 805.93 980.1 A11.97 11.97 0 0 0 817.2 988 L858 988 A10.62 10.62 0 0 0 868.5 979 A7.63 7.63 0 0 0 865.69 971.85 A89.47 89.47 0 0 1 859 966 A21.43 21.43 0 0 0 850.6 960.99 A949.66 949.66 0 0 0 841 958 A21.89 21.89 0 0 1 827 945 A145.92 145.92 0 0 1 819.1 916.29 A383.35 383.35 0 0 0 813 887 A3177.17 3177.17 0 0 1 838 935 A39.62 39.62 0 0 0 849.58 948.74 A51.69 51.69 0 0 1 862 962 L877.13 985.27 A6 6 0 0 0 882.16 988 L922 988 A13.15 13.15 0 0 0 929.59 985.59 A8.07 8.07 0 0 0 933 979 A16.22 16.22 0 0 0 927.41 966.74 A46.9 46.9 0 0 0 915 959 A33.81 33.81 0 0 0 906.18 956.6 A70.68 70.68 0 0 0 897 956 A26.18 26.18 0 0 1 878.22 948.06 A62.29 62.29 0 0 1 866 930 A701.87 701.87 0 0 1 846 880 A155.47 155.47 0 0 1 837 826 A86.66 86.66 0 0 1 846.2 788.16 A170.66 170.66 0 0 1 868 755 A878.52 878.52 0 0 1 880 741 A1895.9 1895.9 0 0 0 896.6 721.78 A126.86 126.86 0 0 0 911 701 A95.8 95.8 0 0 0 923 656 A135.08 135.08 0 0 0 916 611 A139.69 139.69 0 0 1 909 575 A57.43 57.43 0 0 1 919 539 A60.84 60.84 0 0 1 934.11 523.72 A111.78 111.78 0 0 1 953 513 A167.09 167.09 0 0 1 975 505 A222.97 222.97 0 0 1 982.69 502.95 A28.18 28.18 0 0 0 990 500 A25.46 25.46 0 0 0 1002 484 A151.11 151.11 0 0 0 1006 458 A78.11 78.11 0 0 0 982 449 A47.82 47.82 0 0 1 968.16 443.97 A468.54 468.54 0 0 0 955 437 A87.49 87.49 0 0 0 933.54 429.39 A643.09 643.09 0 0 0 911 425 L884 373 A406.23 406.23 0 0 0 872 430 L837 363 A1114.5 1114.5 0 0 0 819 400 A114.86 114.86 0 0 0 809 436 L808.02 445 A42.14 42.14 0 0 0 808 454 A81.08 81.08 0 0 0 812 472 A36.79 36.79 0 0 0 816.48 480.86 A17.15 17.15 0 0 1 819.5 490 A35.73 35.73 0 0 1 815.25 508.18 A89.79 89.79 0 0 0 808 526 A1088.44 1088.44 0 0 1 797 562 A156.74 156.74 0 0 1 780 598 A76.47 76.47 0 0 1 764 616 A109.18 109.18 0 0 1 713.73 639.05 A327.79 327.79 0 0 1 657 644 A294 294 0 0 0 380.73 837.45 A305.56 305.56 0 0 0 373.26 860.85 A90.97 90.97 0 0 0 370 885 A255.08 255.08 0 0 0 376 940 L476.71 920.83Z';
  const GOZ = 'M955.80 455.73 A27.95 27.95 0 0 1 919.20 450.27 A27.95 27.95 0 0 1 955.80 455.73Z';
  const YILDIZ = 'M665 453 L616.85 443.64 A12 12 0 0 1 607.36 434.15 L598 386 L588.64 434.15 A12 12 0 0 1 579.15 443.64 L531 453 L579.15 462.36 A12 12 0 0 1 588.64 471.85 L598 520 L607.36 471.85 A12 12 0 0 1 616.85 462.36 L665 453Z';

  const yol = (renk, veri) => `<path fill="${renk}" d="${veri}"/>`;
  const kapak = document.createElement('div');
  kapak.className = 'giris';
  kapak.innerHTML =
    '<svg class="giris-amblem" viewBox="160 170 870 870" aria-hidden="true">' +
      yol('#F47F3E', KUYRUK) + HALKALAR.map(([renk, veri]) => yol(renk, veri)).join('') +
      yol('#F47F3E', GOVDE) + yol('#FCE6BF', GOZ) + yol('#FCE6BF', YILDIZ) +
    '</svg><p class="giris-not" role="status" hidden>Ofis hazırlanıyor…</p>';
  document.body.prepend(kapak);

  const not = kapak.querySelector('.giris-not');
  const notZamani = setTimeout(() => { not.hidden = false; }, 1600);
  const sonSure = setTimeout(kapagiKaldir, 12000);
  let kapakSonmesi, baslik, baslikZamani;

  function kapagiKaldir() {
    clearTimeout(notZamani);
    clearTimeout(sonSure);
    removeEventListener('error', kapagiSondur);
    kapak.remove();
  }

  function kapagiSondur() {
    clearTimeout(notZamani);
    if (!kapak.isConnected || kapakSonmesi) return;
    kapakSonmesi = kapak.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 600, fill: 'forwards' });
    kapakSonmesi.onfinish = kapagiKaldir;
  }

  function baslikKur() {
    baslik = document.createElement('div');
    baslik.className = 'giris-baslik';
    baslik.setAttribute('aria-hidden', 'true');
    let sira = 0;
    baslik.innerHTML = 'Uzay Ofisi'.replace(/\S/g, harf =>
      `<span style="--sira:${sira++}">${harf}</span>`);
    document.body.append(baslik);
    addEventListener('ofis-ucus-iniyor', ucusuBitir, { once: true });
  }

  function basligiSondur() {
    clearTimeout(baslikZamani);
    if (!baslik) return;
    const kart = baslik;
    baslik = null;
    kart.animate([{ opacity: 1, translate: '0 0' }, { opacity: 0, translate: '0 -24px' }], {
      duration: 600, easing: 'ease-out', fill: 'forwards',
    }).onfinish = () => kart.remove();
  }

  function ucusuBitir() {
    kapagiKaldir();
    basligiSondur();
    ['.ustbar', '#selam', '.sag', '#komut', '#mod', '#etiketler'].forEach((secici, sira) => {
      const oge = document.querySelector(secici);
      if (!oge || !oge.getClientRects().length) return;
      const stil = getComputedStyle(oge);
      if (stil.visibility !== 'visible' || stil.opacity === '0') return;
      const kareler = secici === '#etiketler'
        ? [{ opacity: 0 }, { opacity: 1 }]
        : [{ opacity: 0, translate: '0 10px' }, { opacity: 1, translate: '0 0' }];
      oge.animate(kareler, { duration: 560, delay: sira * 70, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'backwards' });
    });
  }

  addEventListener('ofis-ucus-basladi', baslikKur, { once: true });
  addEventListener('ofis-hazir', () => {
    clearTimeout(notZamani);
    removeEventListener('ofis-ucus-basladi', baslikKur);
    if (baslik) baslikZamani = setTimeout(basligiSondur, 1700);   // 2,4 sn'lik uçuşta inişten önce çekilsin
    requestAnimationFrame(() => requestAnimationFrame(() => {
      kapagiSondur();
      baslik?.classList.add('yuksel');
    }));
  }, { once: true });
  addEventListener('error', kapagiSondur, { once: true });
})();
