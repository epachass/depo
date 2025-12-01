import { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import axios from 'axios';
import { API } from '@/App';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Printer } from 'lucide-react';

const PaymentPlanView = () => {
  const [searchParams] = useSearchParams();
  const lawsuitId = searchParams.get('id');
  const [paymentPlan, setPaymentPlan] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (lawsuitId) {
      fetchPaymentPlan();
    }
  }, [lawsuitId]);

  const fetchPaymentPlan = async () => {
    try {
      const response = await axios.get(`${API}/lawsuits/${lawsuitId}/payment-plan`);
      setPaymentPlan(response.data);
    } catch (error) {
      console.error('Error fetching payment plan:', error);
    } finally {
      setLoading(false);
    }
  };

  const formatCurrency = (amount) => {
    return new Intl.NumberFormat('tr-TR', {
      style: 'currency',
      currency: 'TRY',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    }).format(amount);
  };

  const handlePrint = () => {
    window.print();
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="spinner"></div>
      </div>
    );
  }

  if (!paymentPlan) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-xl text-gray-600">Ödeme planı bulunamadı</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-200 p-8">
      <div className="max-w-5xl mx-auto">
        {/* Print Button */}
        <div className="mb-4 no-print">
          <Button onClick={handlePrint} className="bg-red-700 hover:bg-red-800">
            <Printer className="w-4 h-4 mr-2" />
            Yazdır / İndir
          </Button>
        </div>

        {/* Document */}
        <Card className="shadow-2xl border-4 border-red-700">
          <CardContent className="p-0 bg-white" id="payment-plan-document">
            {/* Ziraat Bankası Header with Logo */}
            <div className="bg-gradient-to-r from-red-700 via-red-600 to-red-700 text-white p-6">
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-4">
                  {/* Ziraat Logo */}
                  <div className="w-20 h-20 bg-white rounded-full flex items-center justify-center shadow-lg">
                    <img 
                      src="https://upload.wikimedia.org/wikipedia/commons/thumb/0/0b/Ziraat_Bankas%C4%B1_logo.svg/1200px-Ziraat_Bankas%C4%B1_logo.svg.png" 
                      alt="Ziraat Bankası"
                      className="w-16 h-16 object-contain"
                      onError={(e) => {
                        e.target.style.display = 'none';
                        e.target.parentElement.innerHTML = '<div class="text-red-700 font-bold text-2xl">Z</div>';
                      }}
                    />
                  </div>
                  <div>
                    <h1 className="text-2xl font-bold">T.C. ZİRAAT BANKASI A.Ş.</h1>
                    <p className="text-red-100 text-sm">Türkiye'nin Bankası</p>
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-sm text-red-100">Belge No</p>
                  <p className="font-bold text-base">{paymentPlan.document_number}</p>
                  <p className="text-xs text-red-100 mt-1">{paymentPlan.document_date}</p>
                </div>
              </div>
            </div>

            {/* Court Decision Banner */}
            <div className="bg-amber-50 border-y-4 border-amber-700 p-5">
              <div className="flex items-center justify-center mb-2">
                <svg className="w-10 h-10 text-amber-800" fill="currentColor" viewBox="0 0 20 20">
                  <path d="M10 2a1 1 0 011 1v1.323l3.954 1.582 1.599-.8a1 1 0 01.894 1.79l-1.233.616 1.738 5.42a1 1 0 01-.285 1.05A3.989 3.989 0 0115 15a3.989 3.989 0 01-2.667-1.019 1 1 0 01-.285-1.05l1.715-5.349L11 6.477V16h2a1 1 0 110 2H7a1 1 0 110-2h2V6.477L6.237 7.582l1.715 5.349a1 1 0 01-.285 1.05A3.989 3.989 0 015 15a3.989 3.989 0 01-2.667-1.019 1 1 0 01-.285-1.05l1.738-5.42-1.233-.617a1 1 0 01.894-1.788l1.599.799L9 4.323V3a1 1 0 011-1z" />
                </svg>
              </div>
              <h2 className="text-2xl font-bold text-amber-900 mb-1 text-center">{paymentPlan.document_title}</h2>
              <p className="text-amber-800 font-bold text-center">{paymentPlan.document_subtitle}</p>
              <p className="text-amber-700 mt-2 text-center font-semibold">{paymentPlan.court.name}</p>
              <p className="text-amber-700 text-center text-sm">Karar Tarihi: {paymentPlan.court.decision_date} | Karar No: {paymentPlan.court.decision_number}</p>
            </div>

            <div className="p-10">
              {/* Company Info */}
              <div className="mb-6 bg-red-50 p-5 rounded border-l-4 border-red-700">
                <h2 className="text-lg font-bold text-red-900 mb-3 uppercase">Alacaklı Şirket Bilgileri</h2>
                <div className="space-y-1 text-gray-800 text-sm">
                  <p className="font-bold text-base">{paymentPlan.company.name}</p>
                  <p>{paymentPlan.company.address}</p>
                  <p>Vergi Dairesi: {paymentPlan.company.tax_office}</p>
                  <p>Vergi No: {paymentPlan.company.tax_number}</p>
                  <p className="font-semibold text-red-800 mt-2">Yetkili: {paymentPlan.company.representative}</p>
                </div>
              </div>

              {/* Agreement Summary */}
              <div className="mb-6 bg-gradient-to-br from-green-50 to-green-100 p-5 rounded border-2 border-green-700 shadow-lg">
                <h2 className="text-xl font-bold text-green-900 mb-3 text-center uppercase">Alacak ve Taksit Özeti</h2>
                <div className="bg-white p-3 rounded mb-3">
                  <div className="grid grid-cols-2 gap-3 text-center text-sm">
                    <div className="border-r border-gray-300 pr-2">
                      <p className="text-gray-600 text-xs mb-1">Blokeli Hesap Bakiyesi</p>
                      <p className="text-xl font-bold text-blue-700">{formatCurrency(paymentPlan.agreement.blocked_account_amount)}</p>
                    </div>
                    <div className="pl-2">
                      <p className="text-gray-600 text-xs mb-1">Tahakkuk Eden Faiz</p>
                      <p className="text-xl font-bold text-orange-700">{formatCurrency(paymentPlan.agreement.accrued_interest)}</p>
                    </div>
                  </div>
                </div>
                <div className="bg-green-700 text-white p-3 rounded text-center mb-3">
                  <p className="text-xs mb-1">TOPLAM ALACAK TUTARI</p>
                  <p className="text-3xl font-bold">{formatCurrency(paymentPlan.agreement.total_amount)}</p>
                </div>
                <div className="grid grid-cols-2 gap-3 text-sm">
                  <div className="bg-white p-2 rounded text-center">
                    <p className="text-gray-600 text-xs">Taksit Sayısı</p>
                    <p className="text-xl font-bold text-green-700">{paymentPlan.agreement.installment_count}</p>
                  </div>
                  <div className="bg-white p-2 rounded text-center">
                    <p className="text-gray-600 text-xs">Her Taksit</p>
                    <p className="text-xl font-bold text-green-700">{formatCurrency(paymentPlan.agreement.installment_amount)}</p>
                  </div>
                </div>
              </div>

              {/* Installment Schedule */}
              <div className="mb-6">
                <h2 className="text-xl font-bold text-white bg-red-700 p-2 rounded-t uppercase">Taksit Planı - AYLIK Ödeme</h2>
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-sm">
                    <thead>
                      <tr className="bg-red-700 text-white">
                        <th className="border border-red-800 px-3 py-3 text-left">Taksit</th>
                        <th className="border border-red-800 px-3 py-3 text-right">Tutar</th>
                        <th className="border border-red-800 px-3 py-3 text-center">Vade</th>
                        <th className="border border-red-800 px-3 py-3 text-left">IBAN</th>
                      </tr>
                    </thead>
                    <tbody>
                      {paymentPlan.agreement.installments.map((installment, index) => (
                        <tr key={index} className={index % 2 === 0 ? 'bg-red-50' : 'bg-white'}>
                          <td className="border border-gray-300 px-3 py-3 font-bold text-red-700">
                            {installment.number}. TAKSİT
                          </td>
                          <td className="border border-gray-300 px-3 py-3 text-right font-bold text-green-700">
                            {formatCurrency(installment.amount)}
                          </td>
                          <td className="border border-gray-300 px-3 py-3 text-center font-bold">
                            {installment.due_date}
                          </td>
                          <td className="border border-gray-300 px-3 py-3 font-mono text-xs text-blue-700">
                            {paymentPlan.agreement.iban}
                          </td>
                        </tr>
                      ))}
                      <tr className="bg-green-700 text-white font-bold">
                        <td className="border border-green-800 px-3 py-3 text-base">TOPLAM</td>
                        <td className="border border-green-800 px-3 py-3 text-right text-xl">
                          {formatCurrency(paymentPlan.agreement.total_amount)}
                        </td>
                        <td className="border border-green-800 px-3 py-3" colSpan="2"></td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Legal Basis */}
              <div className="mb-6 bg-gray-50 border-l-4 border-gray-700 p-5 rounded">
                <h2 className="text-lg font-bold text-gray-900 mb-3 flex items-center uppercase">
                  <svg className="w-5 h-5 mr-2" fill="currentColor" viewBox="0 0 20 20">
                    <path d="M10 2a1 1 0 011 1v1.323l3.954 1.582 1.599-.8a1 1 0 01.894 1.79l-1.233.616 1.738 5.42a1 1 0 01-.285 1.05A3.989 3.989 0 0115 15a3.989 3.989 0 01-2.667-1.019 1 1 0 01-.285-1.05l1.715-5.349L11 6.477V16h2a1 1 0 110 2H7a1 1 0 110-2h2V6.477L6.237 7.582l1.715 5.349a1 1 0 01-.285 1.05A3.989 3.989 0 015 15a3.989 3.989 0 01-2.667-1.019 1 1 0 01-.285-1.05l1.738-5.42-1.233-.617a1 1 0 01.894-1.788l1.599.799L9 4.323V3a1 1 0 011-1z" />
                  </svg>
                  Hukuki Dayanak ve Şartlar
                </h2>
                <ol className="list-decimal list-inside space-y-2 text-gray-700 text-xs leading-relaxed">
                  {paymentPlan.legal_basis.map((term, index) => (
                    <li key={index} className="pl-1">
                      <span className="font-medium">{term}</span>
                    </li>
                  ))}
                </ol>
              </div>

              {/* Execution Clause */}
              <div className="mb-6 bg-amber-100 border-4 border-amber-700 p-4 rounded">
                <div className="flex items-start space-x-2">
                  <svg className="w-6 h-6 text-amber-800 flex-shrink-0 mt-1" fill="currentColor" viewBox="0 0 20 20">
                    <path fillRule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                  </svg>
                  <div>
                    <h3 className="text-base font-bold text-amber-900 mb-1 uppercase">Mahkeme Kararı - İcra Emri</h3>
                    <p className="text-gray-800 text-xs leading-relaxed font-semibold">
                      {paymentPlan.execution_clause}
                    </p>
                  </div>
                </div>
              </div>

              {/* Signatures */}
              <div className="mt-8 pt-6 border-t-4 border-gray-700">
                {/* Court Approval */}
                <div className="bg-gray-100 p-4 rounded border-2 border-gray-700 mb-5">
                  <h3 className="text-base font-bold text-gray-900 mb-3 text-center uppercase">Mahkeme Onayı</h3>
                  <div className="text-center">
                    <p className="font-bold text-red-900 text-sm">{paymentPlan.signatures.court}</p>
                    {/* Stamp */}
                    <div className="my-3 mx-auto w-48 h-48 border-4 border-red-900 rounded-full flex items-center justify-center bg-red-50 relative">
                      <div className="text-center">
                        <p className="text-xs font-bold text-red-900 leading-tight">
                          {paymentPlan.signatures.judge_stamp.split('\n').map((line, i) => (
                            <span key={i}>{line}<br/></span>
                          ))}
                        </p>
                      </div>
                      {/* Signature overlay */}
                      <div className="absolute bottom-8 left-1/2 transform -translate-x-1/2">
                        <div className="font-serif italic text-2xl text-red-900 font-bold" style={{transform: 'rotate(-10deg)'}}>
                          {paymentPlan.signatures.judge_signature}
                        </div>
                      </div>
                    </div>
                    <p className="font-bold text-sm">{paymentPlan.signatures.judge}</p>
                    <p className="text-xs text-gray-600">{paymentPlan.signatures.clerk}</p>
                    <p className="text-xs text-gray-500 mt-1">Tarih: {paymentPlan.court.decision_date}</p>
                  </div>
                </div>
                
                <div className="grid grid-cols-2 gap-5 text-sm">
                  {/* Bank Representative */}
                  <div className="bg-red-50 p-4 rounded border-2 border-red-700">
                    <h4 className="font-bold text-red-900 mb-3 text-center uppercase text-xs">Banka Temsilcisi</h4>
                    {/* Bank Stamp */}
                    <div className="mx-auto w-32 h-32 border-4 border-red-800 rounded flex items-center justify-center bg-white mb-2 relative">
                      <div className="text-center">
                        <p className="text-[10px] font-bold text-red-900 leading-tight">
                          {paymentPlan.signatures.bank_stamp.split('\n').map((line, i) => (
                            <span key={i}>{line}<br/></span>
                          ))}
                        </p>
                      </div>
                      {/* Signature */}
                      <div className="absolute bottom-3 left-1/2 transform -translate-x-1/2">
                        <div className="font-serif italic text-base text-red-900 font-bold" style={{transform: 'rotate(-5deg)'}}>
                          A.Yılmaz
                        </div>
                      </div>
                    </div>
                    <p className="font-bold text-gray-900 text-xs text-center">{paymentPlan.signatures.bank_representative}</p>
                    <p className="text-[10px] text-gray-600 text-center">{paymentPlan.signatures.bank_signature}</p>
                  </div>

                  {/* Company Representative */}
                  <div className="bg-orange-50 p-4 rounded border-2 border-orange-700">
                    <h4 className="font-bold text-orange-900 mb-3 text-center uppercase text-xs">Şirket Temsilcisi</h4>
                    {/* Company Stamp */}
                    <div className="mx-auto w-32 h-32 border-4 border-orange-800 rounded flex items-center justify-center bg-white mb-2 relative">
                      <div className="text-center">
                        <p className="text-[10px] font-bold text-orange-900 leading-tight">
                          {paymentPlan.signatures.company_stamp.split('\n').map((line, i) => (
                            <span key={i}>{line}<br/></span>
                          ))}
                        </p>
                      </div>
                      {/* ATEŞ Signature - Italic */}
                      <div className="absolute bottom-3 left-1/2 transform -translate-x-1/2">
                        <div className="font-serif italic text-xl text-orange-900 font-bold" style={{transform: 'rotate(-8deg)'}}>
                          {paymentPlan.signatures.company_signature}
                        </div>
                      </div>
                    </div>
                    <p className="font-bold text-gray-900 text-xs text-center">{paymentPlan.signatures.company_representative}</p>
                  </div>
                </div>
              </div>

              {/* QR Code and Footer */}
              <div className="mt-6 pt-5 border-t-2 border-gray-400">
                <div className="flex items-center justify-between">
                  {/* QR Code */}
                  <div className="text-center">
                    <div className="w-32 h-32 bg-white border-2 border-gray-800 flex items-center justify-center mb-2">
                      <svg viewBox="0 0 100 100" className="w-full h-full p-1">
                        <rect width="100" height="100" fill="white"/>
                        <rect x="5" y="5" width="15" height="15" fill="black"/>
                        <rect x="25" y="5" width="5" height="5" fill="black"/>
                        <rect x="35" y="5" width="10" height="5" fill="black"/>
                        <rect x="50" y="5" width="5" height="5" fill="black"/>
                        <rect x="60" y="5" width="5" height="5" fill="black"/>
                        <rect x="70" y="5" width="5" height="5" fill="black"/>
                        <rect x="80" y="5" width="15" height="15" fill="black"/>
                        <rect x="5" y="25" width="5" height="5" fill="black"/>
                        <rect x="15" y="25" width="5" height="5" fill="black"/>
                        <rect x="30" y="25" width="10" height="10" fill="black"/>
                        <rect x="50" y="25" width="15" height="5" fill="black"/>
                        <rect x="70" y="25" width="10" height="5" fill="black"/>
                        <rect x="85" y="25" width="5" height="5" fill="black"/>
                        <rect x="5" y="35" width="10" height="10" fill="black"/>
                        <rect x="20" y="40" width="5" height="5" fill="black"/>
                        <rect x="35" y="35" width="5" height="10" fill="black"/>
                        <rect x="45" y="35" width="10" height="5" fill="black"/>
                        <rect x="60" y="40" width="10" height="5" fill="black"/>
                        <rect x="75" y="35" width="5" height="10" fill="black"/>
                        <rect x="85" y="40" width="10" height="5" fill="black"/>
                        <rect x="5" y="50" width="5" height="15" fill="black"/>
                        <rect x="15" y="50" width="10" height="5" fill="black"/>
                        <rect x="30" y="55" width="5" height="10" fill="black"/>
                        <rect x="40" y="50" width="15" height="5" fill="black"/>
                        <rect x="60" y="55" width="5" height="5" fill="black"/>
                        <rect x="70" y="50" width="10" height="10" fill="black"/>
                        <rect x="85" y="55" width="10" height="10" fill="black"/>
                        <rect x="10" y="70" width="5" height="5" fill="black"/>
                        <rect x="25" y="65" width="10" height="10" fill="black"/>
                        <rect x="40" y="70" width="5" height="5" fill="black"/>
                        <rect x="50" y="65" width="10" height="10" fill="black"/>
                        <rect x="65" y="70" width="10" height="5" fill="black"/>
                        <rect x="5" y="80" width="15" height="15" fill="black"/>
                        <rect x="25" y="85" width="10" height="5" fill="black"/>
                        <rect x="45" y="80" width="5" height="10" fill="black"/>
                        <rect x="55" y="85" width="10" height="10" fill="black"/>
                        <rect x="70" y="80" width="5" height="5" fill="black"/>
                        <rect x="80" y="80" width="15" height="15" fill="black"/>
                      </svg>
                    </div>
                    <p className="text-[10px] text-gray-700 font-medium leading-tight">
                      {paymentPlan.qr_code_text.split('\n').map((line, i) => (
                        <span key={i}>{line}<br/></span>
                      ))}
                    </p>
                  </div>
                  
                  {/* Footer Info */}
                  <div className="flex-1 text-right px-4">
                    <p className="text-xs text-gray-600 leading-relaxed">
                      Bu belge Ankara 3. İdari Tam Yargı Mahkemesi<br/>
                      kararı ile <span className="font-bold text-red-700">EMREDİLMİŞTİR</span>.<br/>
                      Elektronik ortamda oluşturulmuştur ve yasal olarak geçerlidir.
                    </p>
                    <p className="text-[10px] text-gray-500 mt-2">
                      Belge Oluşturma: {new Date().toLocaleDateString('tr-TR', { 
                        day: '2-digit', 
                        month: 'long', 
                        year: 'numeric' 
                      })}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Bottom Red Bar */}
            <div className="bg-red-700 text-white text-center py-2 text-xs font-semibold">
              T.C. ZİRAAT BANKASI A.Ş. - ANKARA 3. İDARİ TAM YARGI MAHKEMESİ KARARI
            </div>
          </CardContent>
        </Card>
      </div>

      <style>{`
        @media print {
          .no-print {
            display: none !important;
          }
          body {
            background: white !important;
          }
          #payment-plan-document {
            box-shadow: none !important;
          }
        }
      `}</style>
    </div>
  );
};

export default PaymentPlanView;
