const otp = new OtpVerification(document.getElementById('otp-root'), {
  length: 4,
  email: 's•••••@gmail.com',

  // Ganti isi fungsi ini dengan request ke backend kamu.
  // Harus mengembalikan true (kode benar) / false (kode salah).
  onVerify: async (code) => {
    await new Promise(r => setTimeout(r, 600));      // simulasi network
    return code === '1234';
  },

  onResend: async () => { /* await fetch('/api/otp/resend', { method: 'POST' }) */ },

  // Saat "Continue" ditekan: arahkan ke halaman berikutnya.
  // Di demo ini kita hanya me-reset supaya animasinya bisa dilihat ulang.
  onContinue: (inst) => inst.reset()
});
