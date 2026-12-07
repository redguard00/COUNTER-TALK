// Counter Talk — Otomatik güncelleme (electron-updater)
// Açılıştan 10 sn sonra kontrol, her 6 saatte bir yeniden kontrol
// Geliştirme modunda (!app.isPackaged) hiçbir şey yapma
'use strict';

module.exports = { initUpdater };

function initUpdater(getMainWindow) {
  // Geliştirme modunda hiçbir şey yapma
  const { app } = require('electron');
  if (!app.isPackaged) return;

  const { autoUpdater } = require('electron-updater');

  // Hiçbir logger ayarlamıyoruz; sadece console kullanıyoruz
  autoUpdater.logger = null;

  // İlk kontrol: 10 sn sonra
  setTimeout(() => checkForUpdates(), 10000);

  // Her 6 saatte bir yeniden kontrol (ms cinsinden)
  setInterval(() => checkForUpdates(), 6 * 60 * 60 * 1000);

  // Güncelleme hazırlanınca
  autoUpdater.on('update-downloaded', (info) => {
    const mainWindow = getMainWindow();
    if (!mainWindow) return;

    // Türkçe diyalog
    const { dialog } = require('electron');
    dialog.showMessageBox(mainWindow, {
      type: 'info',
      title: 'Yeni Sürüm',
      message: `Yeni sürüm hazır (${info.version}). Şimdi yeniden başlatılsın mı?`,
      buttons: ['Evet', 'Hayır']
    }).then((result) => {
      if (result.response === 0) {
        // Evet'i seçerse
        autoUpdater.quitAndInstall();
      } else {
        // Hayır'ı seçerse, çıkışta kurulacak
        // (autoUpdater bunu otomatik yapıyor)
      }
    });
  });

  // Hata olursa sadece günlüğe yaz
  autoUpdater.on('error', (error) => {
    console.log('Güncelleme hatası:', error);
  });

  function checkForUpdates() {
    autoUpdater.checkForUpdates().catch((error) => {
      console.log('Güncelleme kontrolü hatası:', error);
    });
  }
}
